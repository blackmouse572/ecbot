import { normalizeTagName } from '@app/modules/customer/utils/tag-name.util';
import { ENUM_CUSTOMER_TAG_EVENT_ACTOR } from '../enums/customer-tag.enum';
import { HttpService } from '@nestjs/axios';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModuleRef } from '@nestjs/core';
import * as Sentry from '@sentry/nestjs';
import { firstValueFrom } from 'rxjs';
import { ConversationRepository } from '@app/modules/conversation/repository/repositories/conversation.repository';
import { MessageRepository } from '@app/modules/conversation/repository/repositories/message.repository';
import { ENUM_MESSAGE_DIRECTION } from '@app/modules/conversation/enums/message.enum';
import { customerHistoryText } from '@app/modules/conversation/utils/message-attachment';
import {
    CUSTOMER_TAG_CLASSIFIER_HTTP_TIMEOUT_MS,
    CUSTOMER_TAG_CLASSIFIER_MAX_ATTEMPTS,
    CUSTOMER_TAG_CLASSIFIER_MESSAGE_WINDOW,
    CUSTOMER_TAG_CLASSIFIER_SENTRY_QUEUE,
    ENUM_CUSTOMER_TAG_CLASSIFIER_PROCESS,
} from '../constants/customer-tag-classifier.constant';
import { CustomerTagClassifierTaskDto } from '../dtos/customer-tag-classifier.task.dto';
import { CustomerTagAssignmentService } from './customer-tag-assignment.service';
import { CustomerTagService } from './customer-tag.service';
import { CustomerRepository } from '../repository/repositories/customer.repository';
import { CustomerTagClassifierService } from './customer-tag-classifier.service';
import { CustomerMarketingSignalService } from './customer-marketing-signal.service';
import {
    ICustomerMarketingSignal,
    ICustomerMarketingSignalProductGroup,
    ICustomerChatSaleSignal,
    ICustomerPurchaseSignal,
} from '../interfaces/customer-marketing-signal.interface';
import {
    ICustomerFactChange,
    ICustomerFactClassifierInput,
} from '../interfaces/customer-fact.interface';
import { CustomerFactService } from './customer-fact.service';
import { CustomerService } from './customer.service';
import { getInternalAuthHeader } from '@app/common/utils/gcp-id-token.util';
import { getInternalTokenHeader } from '@app/common/utils/ai-internal-headers.util';
import {
    AI_USAGE_METER,
    AiUsageMeter,
    ENUM_AI_USAGE_SOURCE,
} from '@app/app/ai-usage-meter.interface';
import { parseWireTokenUsage } from '@app/modules/chatbot/interfaces/token-usage-wire.interface';
import { KnowledgeGapRepository } from '@app/modules/knowledge-base/repository/repositories/knowledge-gap.repository';
import { AbandonedIntentFollowupService } from '@app/modules/platform/services/abandoned-intent-followup.service';

interface IClassifierMessagePayload {
    role: 'user' | 'bot' | 'operator' | 'system';
    text: string;
    ts: string;
}

interface IClassifierToolCallPayload {
    name: string;
    input: string;
    output: string;
    ts: string;
}

interface IClassifierTagDef {
    name: string;
    emoji: string | null;
    description: string;
}

interface IClassifierResponse {
    tags_to_add?: string[];
    tags_to_remove?: string[];
    profile_summary?: string;
    marketing_signals?: ICustomerMarketingSignal[];
    purchases?: ICustomerPurchaseSignal[];
    chat_purchase?: ICustomerChatSaleSignal | null;
    followup_hour?: number | null;
    customer_upset?: boolean;
    unanswered_questions?: { message_index: number; question: string }[];
    fact_changes?: ICustomerFactChange[];
    customer_phone?: { message_index: number; phone: string } | null;
    usage?: unknown;
    model?: string;
}

@Injectable()
export class CustomerTagClassifierTaskService {
    private readonly logger = new Logger(CustomerTagClassifierTaskService.name);
    private readonly aiBackendUrl: string;

    constructor(
        private readonly conversationRepository: ConversationRepository,
        private readonly messageRepository: MessageRepository,
        private readonly customerRepository: CustomerRepository,
        private readonly customerTagService: CustomerTagService,
        private readonly customerTagAssignmentService: CustomerTagAssignmentService,
        private readonly classifierService: CustomerTagClassifierService,
        private readonly marketingSignalService: CustomerMarketingSignalService,
        private readonly httpService: HttpService,
        private readonly configService: ConfigService,
        private readonly knowledgeGapRepository: KnowledgeGapRepository,
        private readonly factService: CustomerFactService,
        private readonly customerService: CustomerService,
        // PlatformModule imports this module, so the nudge is looked up lazily.
        private readonly moduleRef: ModuleRef,
        @Optional()
        @Inject(AI_USAGE_METER)
        private readonly meter?: AiUsageMeter
    ) {
        this.aiBackendUrl =
            this.configService.get<string>('ai.backend.url') ??
            'http://localhost:8000';
    }

    async handle(
        dto: CustomerTagClassifierTaskDto,
        retryCount: number
    ): Promise<void> {
        if (dto.jobName !== ENUM_CUSTOMER_TAG_CLASSIFIER_PROCESS.CLASSIFY) {
            this.logger.warn(`Unknown job name: ${dto.jobName}`);
            return;
        }

        try {
            await this.classify(dto.conversationId, dto.snapshotKey);
        } catch (err) {
            const attempt = retryCount + 1;
            this.logger.error(
                `classify failed conv=${dto.conversationId} attempt=${attempt}/${CUSTOMER_TAG_CLASSIFIER_MAX_ATTEMPTS}: ${(err as Error).message}`
            );
            if (attempt >= CUSTOMER_TAG_CLASSIFIER_MAX_ATTEMPTS) {
                Sentry.captureException(err, {
                    tags: {
                        queue: CUSTOMER_TAG_CLASSIFIER_SENTRY_QUEUE,
                        conversation_id: dto.conversationId,
                    },
                });
                // Acknowledge: a throw made Cloud Tasks retry past the limit,
                // an LLM call each time.
                return;
            }
            throw err;
        }
    }

    private async classify(
        conversationId: string,
        snapshotKey: string
    ): Promise<void> {
        const conversation = await this.conversationRepository.findOneById(
            conversationId,
            {
                populate: [
                    'contactPoint',
                    'contactPoint.customer',
                    'chatbot',
                    'chatbot.workspace',
                ] as any,
            } as any
        );

        if (!conversation) {
            this.logger.debug(
                `classify: conversation ${conversationId} not found — likely deleted`
            );
            return;
        }

        const contactPoint: any = (conversation as any).contactPoint;
        const customerId: string | undefined =
            contactPoint?.customer?.id ?? contactPoint?.customer;
        if (!customerId) {
            this.logger.debug(
                `classify: conversation ${conversationId} has no customer — skipping`
            );
            return;
        }

        // Only a new customer message makes this run stale: the bot's reply a
        // few seconds after it moves lastMessageAt too.
        const latestInbound =
            await this.messageRepository.findLatestInbound(conversationId);
        const currentSnapshot = this.classifierService.buildSnapshotKeyFor(
            latestInbound?.dateSent,
            conversation.status
        );
        if (currentSnapshot !== snapshotKey) {
            this.logger.debug(
                `classify: skipping stale snapshot for conv=${conversationId} ` +
                    `scheduled=${snapshotKey} current=${currentSnapshot}`
            );
            return;
        }

        const chatbot = (conversation as any).chatbot;
        const workspaceId: string | undefined = chatbot?.workspace?.id;
        if (!workspaceId) {
            this.logger.warn(
                `classify: conversation ${conversationId} chatbot has no workspace`
            );
            return;
        }

        // Tags are a nicety: a workspace out of tokens just goes without
        // them. No meter is the public build: allowed, nothing recorded.
        const budget = (await this.meter?.check(workspaceId, chatbot)) ?? {
            allowed: true,
        };
        if (!budget.allowed) {
            this.logger.debug(
                `classify: token budget blocked conv=${conversationId}: ${budget.reason}`
            );
            return;
        }

        const messages = await this.messageRepository.findByConversation(
            conversationId,
            { limit: CUSTOMER_TAG_CLASSIFIER_MESSAGE_WINDOW }
        );
        const recentMessages: IClassifierMessagePayload[] = messages.map(m => ({
            role: this.roleFor(m.authorType, m.direction),
            // A customer's photo reads as what it shows, e.g. a transfer
            // receipt: the sale it proves.
            text:
                m.direction === ENUM_MESSAGE_DIRECTION.INBOUND
                    ? customerHistoryText(m)
                    : (m.text ?? ''),
            ts: m.dateSent.toISOString(),
        }));

        const catalog =
            await this.customerTagService.findAllByWorkspace(workspaceId);
        // A tag that hands off or notifies the team has a side effect, so
        // only the agent applies it during the conversation (#288).
        const hasSideEffect = (t: {
            triggersHandoff: boolean;
            notifiesTeam: boolean;
        }) => t.triggersHandoff || t.notifiesTeam;
        const availableTags: IClassifierTagDef[] = catalog
            .filter(t => !hasSideEffect(t))
            .map(t => ({
                name: t.name,
                emoji: t.emoji ?? null,
                description: t.description ?? '',
            }));

        const currentAssignments =
            await this.customerTagAssignmentService.listByCustomer(customerId);
        const currentTags: string[] = currentAssignments
            .map(a => (a.tag as any)?.name)
            .filter((n: string | undefined): n is string => Boolean(n));

        const productGroups =
            await this.marketingSignalService.listProductGroups(workspaceId);
        const toolCalls =
            await this.marketingSignalService.listToolCalls(conversationId);

        if (availableTags.length === 0) {
            this.logger.debug(
                `classify: workspace ${workspaceId} has no analytical tags — only updating summary`
            );
        }

        const facts = await this.factsInput(customerId, workspaceId);

        const result = await this.callClassifier({
            customer_id: customerId,
            conversation_id: conversationId,
            recent_messages: recentMessages,
            ...facts,
            available_tags: availableTags,
            current_tags: currentTags,
            // Keeps the note on how staff talk to the customer when this
            // conversation had no staff replies.
            current_summary: contactPoint?.customer?.profileSummary ?? '',
            // The recent messages stop at the newest 50; the conversation
            // summary carries what came before them.
            conversation_summary: conversation.memorySummary ?? '',
            product_groups: productGroups,
            tool_calls: toolCalls.map(call => ({
                name: call.name,
                input: call.input,
                output: call.output,
                ts: call.createdAt.toISOString(),
            })),
        });
        await this.recordUsage(workspaceId, chatbot.id, conversationId, result);
        const availableNames = new Set(
            availableTags.map(t => normalizeTagName(t.name))
        );
        const handoffNames = new Set(
            catalog
                .filter(t => hasSideEffect(t))
                .map(t => normalizeTagName(t.name))
        );
        const findTag = (name: string) =>
            catalog.find(t => normalizeTagName(t.name) === name);

        for (const name of (result.tags_to_add ?? []).map(normalizeTagName)) {
            if (!availableNames.has(name) || handoffNames.has(name)) {
                this.logger.debug(
                    `classify: skipping unknown / handoff tag add "${name}" for customer=${customerId}`
                );
                continue;
            }
            const tag = findTag(name);
            if (!tag) continue;
            try {
                await this.customerTagAssignmentService.apply(
                    customerId,
                    tag.id,
                    undefined,
                    {
                        actor: ENUM_CUSTOMER_TAG_EVENT_ACTOR.CLASSIFIER,
                        conversationId,
                    }
                );
            } catch (err) {
                this.logger.warn(
                    `classify: apply tag "${name}" failed: ${(err as Error).message}`
                );
            }
        }

        const currentSet = new Set(currentTags.map(normalizeTagName));
        for (const name of (result.tags_to_remove ?? []).map(
            normalizeTagName
        )) {
            if (!currentSet.has(name) || handoffNames.has(name)) continue;
            const tag = findTag(name);
            if (!tag) continue;
            try {
                await this.customerTagAssignmentService.remove(
                    customerId,
                    tag.id,
                    undefined,
                    {
                        actor: ENUM_CUSTOMER_TAG_EVENT_ACTOR.CLASSIFIER,
                        conversationId,
                    }
                );
            } catch (err) {
                this.logger.warn(
                    `classify: remove tag "${name}" failed: ${(err as Error).message}`
                );
            }
        }

        const summary = (result.profile_summary ?? '').trim();
        if (summary) {
            await this.customerRepository.updateEntity({ id: customerId }, {
                profileSummary: summary,
            } as any);
        }

        // Journey stage, "Tạm hoãn" and Khó chịu from the same call (#500).
        const signals = await this.marketingSignalService.apply(
            {
                customerId,
                workspaceId,
                conversationId,
                messages: messages.map(m => ({
                    id: m.id,
                    dateSent: m.dateSent,
                })),
            },
            result.marketing_signals ?? []
        );
        // A booking or order a tool placed: Mua 1 lần.
        const purchases = await this.marketingSignalService.applyPurchases(
            customerId,
            conversationId,
            toolCalls,
            result.purchases ?? []
        );
        // A sale closed in chat with no tool: Mua 1 lần, or Có thể đã mua.
        const chatSale = purchases
            ? 0
            : await this.marketingSignalService.applyChatSale(
                  customerId,
                  conversationId,
                  messages,
                  result.chat_purchase
              );
        const factChanges = await this.applyFacts(
            customerId,
            workspaceId,
            messages,
            result.fact_changes ?? []
        );
        const phone = await this.savePhone(
            customerId,
            result.customer_phone?.phone
        );
        const gaps = await this.recordKnowledgeGaps(
            workspaceId,
            chatbot.id,
            conversationId,
            result.unanswered_questions ?? []
        );
        const nudge = await this.considerNudge({
            conversationId,
            customerId,
            signals: result.marketing_signals ?? [],
            messages: messages.map(m => ({
                id: m.id,
                dateSent: m.dateSent,
                direction: m.direction,
            })),
            followupHour: result.followup_hour ?? null,
            customerUpset: result.customer_upset ?? false,
            purchases: purchases + chatSale,
        });

        this.logger.log(
            `classify done conv=${conversationId} customer=${customerId} ` +
                `+${(result.tags_to_add ?? []).length}/-${(result.tags_to_remove ?? []).length} ` +
                `summary=${summary ? 'yes' : 'no'} signals=${signals} purchases=${purchases} chatSale=${chatSale} ` +
                `gaps=${gaps} facts=${factChanges} phone=${phone ? 'saved' : 'no'} ` +
                `nudge=${nudge ?? 'none'}`
        );
    }

    /**
     * The 90-day backfill (#500): reads one conversation's messages since
     * `since` for marketing labels only. Free tags and the profile summary
     * are left alone, since an old conversation would overwrite newer ones.
     * The caller checks the token budget.
     */
    async classifyMarketing(
        conversationId: string,
        since: Date
    ): Promise<void> {
        const conversation = await this.conversationRepository.findOneById(
            conversationId,
            {
                populate: [
                    'contactPoint',
                    'contactPoint.customer',
                    'chatbot',
                    'chatbot.workspace',
                ] as any,
            } as any
        );
        const contactPoint: any = (conversation as any)?.contactPoint;
        const customerId: string | undefined =
            contactPoint?.customer?.id ?? contactPoint?.customer;
        const chatbot = (conversation as any)?.chatbot;
        const workspaceId: string | undefined = chatbot?.workspace?.id;
        if (!conversation || !customerId || !workspaceId) return;

        const messages = await this.messageRepository.findByConversationSince(
            conversationId,
            since,
            CUSTOMER_TAG_CLASSIFIER_MESSAGE_WINDOW
        );
        if (!messages.length) return;

        const result = await this.callClassifier({
            customer_id: customerId,
            conversation_id: conversationId,
            recent_messages: messages.map(m => ({
                role: this.roleFor(m.authorType, m.direction),
                text: m.text ?? '',
                ts: m.dateSent.toISOString(),
            })),
            available_tags: [],
            current_tags: [],
            current_summary: '',
            conversation_summary: '',
            product_groups:
                await this.marketingSignalService.listProductGroups(
                    workspaceId
                ),
        });
        await this.recordUsage(workspaceId, chatbot.id, conversationId, result);

        await this.marketingSignalService.apply(
            {
                customerId,
                workspaceId,
                conversationId,
                messages: messages.map(m => ({
                    id: m.id,
                    dateSent: m.dateSent,
                })),
            },
            result.marketing_signals ?? []
        );
    }

    // "Ghi nhớ": a failed read sends no facts; the rest of the run goes on.
    private async factsInput(
        customerId: string,
        workspaceId: string
    ): Promise<ICustomerFactClassifierInput> {
        try {
            return await this.factService.classifierInput(
                customerId,
                workspaceId
            );
        } catch (err) {
            this.logger.warn(
                `classify: facts not read customer=${customerId}: ${(err as Error).message}`
            );
            return { current_facts: [], removed_facts: [] };
        }
    }

    private async applyFacts(
        customerId: string,
        workspaceId: string,
        messages: { id: string }[],
        changes: ICustomerFactChange[]
    ): Promise<number> {
        try {
            return await this.factService.applyClassifierChanges(
                customerId,
                workspaceId,
                messages,
                changes
            );
        } catch (err) {
            this.logger.warn(
                `classify: facts not saved customer=${customerId}: ${(err as Error).message}`
            );
            return 0;
        }
    }

    /** The phone the customer typed in chat, when none is saved yet. */
    private async savePhone(
        customerId: string,
        phone: string | undefined
    ): Promise<boolean> {
        if (!phone) return false;
        try {
            return await this.customerService.fillPhoneIfEmpty(
                customerId,
                phone
            );
        } catch (err) {
            this.logger.warn(
                `classify: phone not saved customer=${customerId}: ${(err as Error).message}`
            );
            return false;
        }
    }

    /** Questions the bot could not answer, for "Thiếu kiến thức". */
    private async recordKnowledgeGaps(
        workspaceId: string,
        chatbotId: string,
        conversationId: string,
        questions: { question: string }[]
    ): Promise<number> {
        let recorded = 0;
        for (const { question } of questions) {
            try {
                await this.knowledgeGapRepository.recordAsked({
                    workspaceId,
                    chatbotId,
                    conversationId,
                    question,
                });
                recorded += 1;
            } catch (err) {
                this.logger.warn(
                    `classify: knowledge gap not saved conv=${conversationId}: ${(err as Error).message}`
                );
            }
        }
        return recorded;
    }

    // A failed nudge must not fail the tags, summary and labels above.
    private async considerNudge(
        input: Parameters<AbandonedIntentFollowupService['consider']>[0]
    ): Promise<string | null> {
        try {
            return await this.moduleRef
                .get(AbandonedIntentFollowupService, { strict: false })
                .consider(input);
        } catch (err) {
            this.logger.warn(
                `classify: nudge failed conv=${input.conversationId}: ${(err as Error).message}`
            );
            return null;
        }
    }

    private async recordUsage(
        workspaceId: string,
        chatbotId: string,
        conversationId: string,
        result: IClassifierResponse
    ): Promise<void> {
        const usage = parseWireTokenUsage(result.usage);
        if (!usage) return;
        await this.meter
            ?.record({
                workspaceId,
                usage,
                source: ENUM_AI_USAGE_SOURCE.TAG_CLASSIFIER,
                chatbotId,
                model: result.model,
                conversationId,
            })
            .catch((err: unknown) =>
                this.logger.warn(
                    `Tag classifier usage not recorded for conversation ${conversationId}: ${err}`
                )
            );
    }

    private roleFor(
        authorType: string,
        direction: string
    ): IClassifierMessagePayload['role'] {
        if (direction === ENUM_MESSAGE_DIRECTION.INBOUND) return 'user';
        if (authorType === 'BOT') return 'bot';
        if (authorType === 'OPERATOR') return 'operator';
        if (authorType === 'SYSTEM') return 'system';
        return 'bot';
    }

    private async callClassifier(
        body: {
            customer_id: string;
            conversation_id: string;
            recent_messages: IClassifierMessagePayload[];
            available_tags: IClassifierTagDef[];
            current_tags: string[];
            current_summary: string;
            conversation_summary: string;
            product_groups: ICustomerMarketingSignalProductGroup[];
            tool_calls?: IClassifierToolCallPayload[];
        } & Partial<ICustomerFactClassifierInput>
    ): Promise<IClassifierResponse> {
        const resp = await firstValueFrom(
            this.httpService.post(
                `${this.aiBackendUrl}/api/customer/classify`,
                body,
                {
                    timeout: CUSTOMER_TAG_CLASSIFIER_HTTP_TIMEOUT_MS,
                    headers: {
                        ...(await getInternalAuthHeader(this.aiBackendUrl)),
                        ...getInternalTokenHeader(this.configService),
                        'Content-Type': 'application/json',
                    },
                }
            )
        );
        const payload = resp.data as {
            data?: IClassifierResponse;
        } & IClassifierResponse;
        return (payload?.data ?? payload ?? {}) as IClassifierResponse;
    }
}
