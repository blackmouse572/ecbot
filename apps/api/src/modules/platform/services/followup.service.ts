import { isAgentSilenced } from '@app/modules/platform/utils/agent-silenced.util';
import { AccountService } from '@app/modules/account/services/account.service';
import { ChatbotAIService } from '@app/modules/chatbot/services/chatbot-ai.service';
import { ChatbotTimezoneService } from '@app/modules/chatbot/services/chatbot-timezone.service';
import { ENUM_CONVERSATION_STATUS } from '@app/modules/conversation/enums/conversation.enum';
import { ENUM_MESSAGE_AUTHOR } from '@app/modules/conversation/enums/message.enum';
import { MessageRepository } from '@app/modules/conversation/repository/repositories/message.repository';
import { ConversationEntity } from '@app/modules/conversation/repository/entities/conversation.entity';
import { ConversationService } from '@app/modules/conversation/services/conversation.service';
import { CUSTOMER_PROACTIVE_CONTACT_GAP_HOURS } from '@app/modules/customer/constants/customer-marketing.constant';
import { customerMessageBlock } from '@app/modules/customer/utils/customer-message-block.util';
import { CustomerMarketingStateRepository } from '@app/modules/customer/repository/repositories/customer-marketing-state.repository';
import { ManifestBuilderService } from '@app/modules/tool/services/manifest-builder.service';
import { ToolInvocationRepository } from '@app/modules/tool/repository/repositories/tool-invocation.repository';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import { IMessageAttachment } from '@app/modules/conversation/interfaces/message-media.interface';
import {
    BadRequestException,
    Inject,
    Injectable,
    Logger,
    Optional,
    UnprocessableEntityException,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { plainToInstance } from 'class-transformer';
import { randomUUID } from 'crypto';
import { DateTime } from 'luxon';
import { IDatabaseFindAllOptions } from '@app/common/database/interfaces/database.interface';
import {
    ABANDONED_INTENT_REASON_PREFIX,
    ENUM_FOLLOWUP_PROCESS,
    ENUM_FOLLOWUP_SKIP_REASON,
    ENUM_FOLLOWUP_STATUS,
    FOLLOWUP_MAX_AHEAD_MINUTES,
    FOLLOWUP_MIN_LEAD_MINUTES,
    FOLLOWUP_QUEUE,
    FOLLOWUP_SKIP_REASON_BY_BLOCK,
    FOLLOWUP_TASK_PREFIX,
    FOLLOWUP_TOOL_LOOKBACK_MS,
    FOLLOWUP_TOOL_RESULTS_LIMIT,
    MAX_PENDING_FOLLOWUPS_PER_CONVERSATION,
    OUTCOME_REASON_MAX_LENGTH,
    PENDING_FOLLOWUP_STATUSES,
} from '../constants/followup.constant';
import { FollowupAdminListResponseDto } from '../dtos/response/followup.admin-list.response.dto';
import { FollowupListResponseDto } from '../dtos/response/followup.list.response.dto';
import { FollowupPendingResponseDto } from '../dtos/response/followup.pending.response.dto';
import {
    IFollowupJob,
    IFollowupOutcome,
    IFollowupWhen,
    IFollowupWorkspaceFilter,
} from '../interfaces/followup.interface';
import { FollowupEntity } from '../repository/entities/followup.entity';
import { FollowupRepository } from '../repository/repositories/followup.repository';
import { PlatformAdapterRegistry } from './platform-adapter.registry';
import { replyChannel } from '../utils/reply-channel.util';
import { StreamingDelivery } from './streaming-delivery.service';
import { TurnContextService } from './turn-context.service';
import { followupTurnMessage } from '../utils/followup-turn-message.util';
import {
    AI_USAGE_METER,
    AiUsageMeter,
    ENUM_AI_USAGE_SOURCE,
} from '@app/app/ai-usage-meter.interface';

@Injectable()
export class FollowupService {
    private readonly logger = new Logger(FollowupService.name);

    constructor(
        private readonly cloudTasksClient: CloudTasksQueueClient,
        private readonly followupRepository: FollowupRepository,
        private readonly accountService: AccountService,
        private readonly chatbotAIService: ChatbotAIService,
        private readonly messageRepository: MessageRepository,
        private readonly registry: PlatformAdapterRegistry,
        private readonly manifestBuilder: ManifestBuilderService,
        private readonly streaming: StreamingDelivery,
        private readonly moduleRef: ModuleRef,
        private readonly turnContext: TurnContextService,
        private readonly timezoneService: ChatbotTimezoneService,
        private readonly toolInvocationRepository: ToolInvocationRepository,
        private readonly marketingStateRepository: CustomerMarketingStateRepository,
        @Optional()
        @Inject(AI_USAGE_METER)
        private readonly meter?: AiUsageMeter
    ) {}

    async schedule(data: IFollowupJob, when: IFollowupWhen): Promise<string> {
        const scheduledAt =
            'at' in when
                ? await this.resolveWallClock(data.conversationId, when.at)
                : new Date(
                      Date.now() + Math.max(0, when.delayMinutes) * 60_000
                  );

        // Not wrapped in a transaction with the insert below: a burst of
        // concurrent schedule() calls for the same conversation can each read
        // the count before any of them commits, so the cap can be exceeded by
        // a handful of rows under a race. Acceptable here — the cap is a spam
        // backstop, not a hard invariant — but a transactional count+insert
        // would close it if that changes.
        const pending = await this.followupRepository.find({
            conversation: data.conversationId,
            status: { $in: PENDING_FOLLOWUP_STATUSES },
            deletedAt: null,
        });
        // A new follow-up for the same reason replaces the pending one: the
        // agent re-schedules on every turn of a topic and rarely cancels.
        const replaced = pending.filter(f =>
            this.sameReason(f.reason, data.reason)
        );
        if (
            pending.length - replaced.length >=
            MAX_PENDING_FOLLOWUPS_PER_CONVERSATION
        ) {
            throw new BadRequestException(
                'followup.schedule.error.tooManyPending'
            );
        }

        const followup = await this.followupRepository.createScheduled({
            chatbotId: data.chatbotId,
            conversationId: data.conversationId,
            prompt: data.prompt,
            reason: data.reason,
            triggerMessageId: data.triggerMessageId,
            scheduledAt,
        });

        try {
            await this.cloudTasksClient.enqueue(
                FOLLOWUP_QUEUE,
                ENUM_FOLLOWUP_PROCESS.FIRE,
                { ...data, followupId: followup.id },
                {
                    taskName: `${FOLLOWUP_TASK_PREFIX}${followup.id}`,
                    scheduleTime: scheduledAt,
                }
            );
        } catch (error: unknown) {
            // No timer exists, so the row would sit as SCHEDULED forever.
            await this.followupRepository.deleteById(followup.id);
            throw error;
        }

        // Only once the new timer exists, so a failed enqueue keeps the old.
        // The new follow-up exists either way; a failed cleanup must not
        // tell the agent that scheduling failed.
        for (const old of replaced) {
            try {
                await this.applyCancellation(old);
            } catch (error: unknown) {
                this.logger.warn(
                    `followup=${old.id} not replaced by ${followup.id}: ${error instanceof Error ? error.message : String(error)}`
                );
            }
        }

        return followup.id;
    }

    private sameReason(a: string, b: string): boolean {
        return a.trim().toLowerCase() === b.trim().toLowerCase();
    }

    /**
     * A local `YYYY-MM-DDTHH:mm` in the conversation's timezone, as an
     * instant. Rejections are 422 so apps/ai can tell "pick another time"
     * apart from the 400 pending cap.
     */
    private async resolveWallClock(
        conversationId: string,
        at: string
    ): Promise<Date> {
        const conversation = await this.conversationService.findOneById(
            conversationId,
            { populate: ['chatbot'] }
        );
        if (!conversation) {
            throw new UnprocessableEntityException(
                'followup.schedule.error.conversationNotFound'
            );
        }
        const zone =
            this.timezoneService.resolveConversationTimezone(conversation);
        const local = DateTime.fromISO(at, { zone });
        if (!local.isValid) {
            throw new UnprocessableEntityException(
                'followup.schedule.error.atInvalid'
            );
        }

        const minutesAhead = (local.toMillis() - Date.now()) / 60_000;
        if (minutesAhead < FOLLOWUP_MIN_LEAD_MINUTES) {
            throw new UnprocessableEntityException(
                'followup.schedule.error.atNotInFuture'
            );
        }
        if (minutesAhead > FOLLOWUP_MAX_AHEAD_MINUTES) {
            throw new UnprocessableEntityException(
                'followup.schedule.error.atTooFar'
            );
        }
        return local.toJSDate();
    }

    async cancel(followupId: string, conversationId: string): Promise<boolean> {
        const followup = await this.followupRepository.findPendingById(
            followupId,
            undefined,
            conversationId
        );
        if (!followup) return false;

        await this.applyCancellation(followup);
        return true;
    }

    async cancelForWorkspace(
        workspaceId: string,
        followupId: string
    ): Promise<{ cancelled: boolean }> {
        const followup = await this.followupRepository.findPendingById(
            followupId,
            workspaceId
        );
        if (!followup) return { cancelled: false };

        await this.applyCancellation(followup);
        return { cancelled: true };
    }

    /** Admin: any pending follow-up, whatever its workspace. */
    async cancelById(followupId: string): Promise<boolean> {
        const followup =
            await this.followupRepository.findPendingById(followupId);
        if (!followup) return false;

        await this.applyCancellation(followup);
        return true;
    }

    /** Admin: follow-ups of every workspace, for the admin list. */
    findAllForAdmin(
        find: Record<string, any>,
        options?: IDatabaseFindAllOptions
    ): Promise<FollowupEntity[]> {
        return this.followupRepository.find(
            { deletedAt: null, ...find },
            {
                ...options,
                populate: [
                    'chatbot.workspace',
                    'conversation',
                    'conversation.account',
                ],
            }
        );
    }

    getTotalForAdmin(find: Record<string, any>): Promise<number> {
        return this.followupRepository.getTotal({ deletedAt: null, ...find });
    }

    mapAdminList(followups: FollowupEntity[]): FollowupAdminListResponseDto[] {
        return plainToInstance(FollowupAdminListResponseDto, followups, {
            excludeExtraneousValues: true,
        });
    }

    async findScheduledByConversation(
        conversationId: string
    ): Promise<FollowupEntity[]> {
        return this.followupRepository.findScheduledByConversation(
            conversationId
        );
    }

    async findAllByWorkspace(
        workspaceId: string,
        filter: IFollowupWorkspaceFilter
    ): Promise<[FollowupEntity[], number]> {
        return this.followupRepository.findAllByWorkspace(workspaceId, filter);
    }

    mapList(followups: FollowupEntity[]): FollowupListResponseDto[] {
        return plainToInstance(FollowupListResponseDto, followups, {
            excludeExtraneousValues: true,
        });
    }

    mapPending(followups: FollowupEntity[]): FollowupPendingResponseDto[] {
        return plainToInstance(FollowupPendingResponseDto, followups, {
            excludeExtraneousValues: true,
        });
    }

    async fire(data: IFollowupJob & { followupId?: string }): Promise<void> {
        const followup = await this.loadFiringRow(data.followupId);
        // `undefined` row + a followupId means the guard already rejected it.
        if (followup === undefined) return;

        if (followup) {
            await this.followupRepository.incrementAttempts(
                followup.id,
                followup.attempts
            );
        }

        const conversation = await this.conversationService.findOneById(
            data.conversationId
        );
        const skipReason =
            this.skipReasonFor(conversation) ??
            (await this.customerRefusedReason(followup, data.customerId)) ??
            (await this.nudgeAnsweredReason(followup, data.conversationId)) ??
            (await this.nudgeCrowdedReason(followup, data.customerId));
        if (skipReason) {
            return this.recordOutcome(followup, data.conversationId, {
                status: ENUM_FOLLOWUP_STATUS.SKIPPED,
                outcomeReason: skipReason,
            });
        }

        await this.generateAndDeliver(followup, data, conversation);
    }

    private get conversationService(): ConversationService {
        return this.moduleRef.get(ConversationService, { strict: false });
    }

    /**
     * Returns the row to log against, `null` when there is none to log against,
     * or `undefined` when this delivery must not run at all.
     */
    private async loadFiringRow(
        followupId?: string
    ): Promise<FollowupEntity | null | undefined> {
        if (!followupId) return null;

        const followup = await this.followupRepository.findById(followupId);
        if (!followup) {
            // Task enqueued before this deploy, or the row was pruned.
            this.logger.warn(
                `Followup ${followupId} has no log row; firing without one`
            );
            return null;
        }

        if (!this.isPending(followup)) {
            // A lost response after a successful delivery would otherwise make
            // the Cloud Tasks retry send the message twice.
            this.logger.log(
                `followup=${followup.id} status=${followup.status} skipped duplicate delivery`
            );
            return undefined;
        }

        return followup;
    }

    private isPending(followup: FollowupEntity): boolean {
        return (
            followup.status === ENUM_FOLLOWUP_STATUS.SCHEDULED ||
            followup.status === ENUM_FOLLOWUP_STATUS.FAILED
        );
    }

    /** `null` when the followup should actually be delivered. */
    private skipReasonFor(
        conversation: ConversationEntity | null
    ): ENUM_FOLLOWUP_SKIP_REASON | null {
        if (!conversation) {
            return ENUM_FOLLOWUP_SKIP_REASON.CONVERSATION_MISSING;
        }
        if (!conversation.botEnabled) {
            return ENUM_FOLLOWUP_SKIP_REASON.BOT_DISABLED;
        }
        if (conversation.status === ENUM_CONVERSATION_STATUS.RESOLVED) {
            return ENUM_FOLLOWUP_SKIP_REASON.CONVERSATION_RESOLVED;
        }

        return null;
    }

    /**
     * The shared rule (customerMessageBlock): "dừng" and Khó chịu stop every
     * message we start; Tạm ngưng stops the bot's own nudge, which is an
     * offer, but not a follow-up the customer agreed to.
     */
    private async customerRefusedReason(
        followup: FollowupEntity | null,
        customerId?: string | null
    ): Promise<ENUM_FOLLOWUP_SKIP_REASON | null> {
        if (!customerId) return null;
        const state =
            await this.marketingStateRepository.findByCustomer(customerId);
        const block = customerMessageBlock(
            state,
            !!followup?.reason.startsWith(ABANDONED_INTENT_REASON_PREFIX)
        );
        return block ? FOLLOWUP_SKIP_REASON_BY_BLOCK[block] : null;
    }

    /**
     * A nudge the bot started itself (not one the agent scheduled with the
     * customer) is moot once the customer writes again: the bot answers
     * that message instead.
     */
    private async nudgeAnsweredReason(
        followup: FollowupEntity | null,
        conversationId: string
    ): Promise<ENUM_FOLLOWUP_SKIP_REASON | null> {
        if (!followup?.reason.startsWith(ABANDONED_INTENT_REASON_PREFIX)) {
            return null;
        }
        // Planned from the customer's newest message (triggerMessageId); a
        // later one, even one sent while the nudge was being planned, means
        // they wrote again.
        const latest =
            await this.messageRepository.findLatestInbound(conversationId);
        return latest && latest.id !== followup.triggerMessageId
            ? ENUM_FOLLOWUP_SKIP_REASON.CUSTOMER_REPLIED
            : null;
    }

    /**
     * A bot-started nudge waits a day after any other message we started to
     * the customer (a follow-up, a nudge or an offer).
     */
    private async nudgeCrowdedReason(
        followup: FollowupEntity | null,
        customerId?: string | null
    ): Promise<ENUM_FOLLOWUP_SKIP_REASON | null> {
        if (
            !customerId ||
            !followup?.reason.startsWith(ABANDONED_INTENT_REASON_PREFIX)
        ) {
            return null;
        }
        const at =
            await this.marketingStateRepository.lastProactiveContactAt(
                customerId
            );
        const gapMs = CUSTOMER_PROACTIVE_CONTACT_GAP_HOURS * 3_600_000;
        return at && Date.now() - at.getTime() < gapMs
            ? ENUM_FOLLOWUP_SKIP_REASON.CONTACTED_TODAY
            : null;
    }

    private async generateAndDeliver(
        followup: FollowupEntity | null,
        data: IFollowupJob,
        conversation: ConversationEntity
    ): Promise<void> {
        const {
            conversationId,
            chatbotId,
            userId,
            providerId,
            customerId,
            contactPointId,
            prompt,
        } = data;

        const account = await this.accountService.findOne(
            { id: providerId },
            { populate: ['chatbot', 'chatbot.workspace'] }
        );
        if (!account?.chatbot) {
            return this.recordOutcome(followup, conversationId, {
                status: ENUM_FOLLOWUP_STATUS.SKIPPED,
                outcomeReason: ENUM_FOLLOWUP_SKIP_REASON.CHATBOT_MISSING,
            });
        }

        const chatbot = account.chatbot;
        if (isAgentSilenced(chatbot, chatbot.workspace)) {
            return this.recordOutcome(followup, conversationId, {
                status: ENUM_FOLLOWUP_STATUS.SKIPPED,
                outcomeReason: ENUM_FOLLOWUP_SKIP_REASON.BOT_DISABLED,
            });
        }
        if (account.repliesPaused) {
            return this.recordOutcome(followup, conversationId, {
                status: ENUM_FOLLOWUP_STATUS.SKIPPED,
                outcomeReason: ENUM_FOLLOWUP_SKIP_REASON.REPLIES_PAUSED,
            });
        }
        const adapter = this.registry.get(account.type);
        const tools = await this.manifestBuilder.build(
            chatbot.id,
            chatbot.workspace.id
        );
        // No burst of its own: every recent row, customer images included,
        // is history.
        const { summary, history } = await this.turnContext.build(
            conversationId,
            { texts: [] },
            chatbot.id
        );

        // A follow-up is our idea, not the customer's — it is the first thing
        // that should stop when the workspace runs out of tokens.
        // No meter is the public build: allowed, and nothing recorded below.
        const budget = (await this.meter?.check(
            chatbot.workspace.id,
            chatbot
        )) ?? { allowed: true };
        if (!budget.allowed) {
            return this.recordOutcome(followup, conversationId, {
                status: ENUM_FOLLOWUP_STATUS.SKIPPED,
                outcomeReason: ENUM_FOLLOWUP_SKIP_REASON.TOKEN_QUOTA_EXHAUSTED,
            });
        }

        // A row-less legacy task has no scheduling time to look back from.
        const invocations = followup
            ? await this.toolInvocationRepository.findSucceededInConversationSince(
                  conversationId,
                  new Date(
                      followup.createdAt.getTime() - FOLLOWUP_TOOL_LOOKBACK_MS
                  ),
                  FOLLOWUP_TOOL_RESULTS_LIMIT
              )
            : [];

        const ac = new AbortController();
        let anyPersisted = false;
        // The reply's tool results are kept on its first message.
        let firstReplyId: string | undefined;
        try {
            const stream = await this.chatbotAIService.streamChat(
                {
                    chatbot_id: chatbotId,
                    workspace_id: chatbot.workspace.id,
                    user_id: userId,
                    provider_id: providerId,
                    message: followupTurnMessage(prompt, invocations),
                    chat_session_id: conversationId,
                    conversation_id: conversationId,
                    customer_id: customerId ?? undefined,
                    contact_point_id: contactPointId ?? undefined,
                    tools,
                    max_tool_iterations: 5,
                    summary,
                    history,
                    channel: replyChannel(
                        account.type,
                        adapter.capabilities.reply
                    ),
                    zones: { chatbot, conversation },
                },
                ac.signal
            );

            const deliveryResult = await this.streaming.deliver({
                adapter,
                account,
                senderId: userId,
                conversationId,
                chatbot, // selects incremental vs buffered by guardrail config
                stream,
                abort: ac,
                isCurrent: async () => true,
                onSegmentPersist: async (
                    segmentText: string,
                    attachments?: IMessageAttachment[]
                ) => {
                    const nonce = randomUUID();
                    const persisted =
                        await this.messageRepository.insertPendingOutbound(
                            conversationId,
                            nonce,
                            {
                                authorType: ENUM_MESSAGE_AUTHOR.BOT,
                                authorId: chatbot.id,
                                text: segmentText,
                                attachments,
                                dateSent: new Date(),
                            }
                        );
                    firstReplyId ??= persisted.id;
                    anyPersisted = true;
                    return nonce;
                },
                onSent: async (nonce: string, externalId: string) => {
                    await this.messageRepository.markOutboundSent(
                        nonce,
                        externalId
                    );
                },
                onFailed: async (nonce: string) => {
                    await this.messageRepository.markOutboundFailed(nonce);
                },
            });
            if (
                deliveryResult.anySent &&
                firstReplyId &&
                deliveryResult.toolNotes.length
            ) {
                await this.messageRepository
                    .setToolNotes(firstReplyId, deliveryResult.toolNotes)
                    .catch((err: unknown) =>
                        this.logger.warn(
                            `setToolNotes failed for ${conversationId}: ${(err as Error).message}`
                        )
                    );
            }
            if (deliveryResult.usage) {
                await this.meter?.record({
                    workspaceId: chatbot.workspace.id,
                    usage: deliveryResult.usage,
                    source: ENUM_AI_USAGE_SOURCE.FOLLOWUP,
                    chatbotId: chatbot.id,
                    accountId: account.id,
                    platform: account.type,
                    model: chatbot.modelTextName,
                    conversationId,
                });
            }

            if (deliveryResult.generationFailed) {
                throw new Error('Followup AI generation failed');
            }
            // Blocked, failed or superseded: nothing reached the customer, so
            // it is not a contact (it must not start their 20-hour wait).
            if (!deliveryResult.anySent) {
                await this.recordOutcome(followup, conversationId, {
                    status: ENUM_FOLLOWUP_STATUS.SKIPPED,
                    outcomeReason: ENUM_FOLLOWUP_SKIP_REASON.NOTHING_SENT,
                });
                return;
            }
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            this.logger.error(
                `Followup generation failed for conversation ${conversationId}: ${message}`
            );
            await this.recordOutcome(followup, conversationId, {
                status: ENUM_FOLLOWUP_STATUS.FAILED,
                outcomeReason: message,
            });
            if (!anyPersisted) throw err;
            return;
        }

        await this.recordOutcome(followup, conversationId, {
            status: ENUM_FOLLOWUP_STATUS.COMPLETED,
        });
    }

    private async applyCancellation(followup: FollowupEntity): Promise<void> {
        await this.deleteTask(`${FOLLOWUP_TASK_PREFIX}${followup.id}`);
        await this.followupRepository.markCancelled(followup.id);
        this.logger.log(
            `followup=${followup.id} status=${ENUM_FOLLOWUP_STATUS.CANCELLED}`
        );
    }

    /** Records the terminal state of a fired followup and logs one line for it. */
    private async recordOutcome(
        followup: FollowupEntity | null,
        conversationId: string,
        outcome: IFollowupOutcome
    ): Promise<void> {
        const outcomeReason = outcome.outcomeReason?.slice(
            0,
            OUTCOME_REASON_MAX_LENGTH
        );

        if (followup) {
            await this.followupRepository.applyOutcome(followup.id, {
                status: outcome.status,
                outcomeReason,
            });
        }

        this.logger.log(
            `followup=${followup?.id ?? 'unknown'} status=${outcome.status} conversation=${conversationId} reason=${outcomeReason ?? '-'}`
        );
    }

    private async deleteTask(taskName: string): Promise<void> {
        try {
            await this.cloudTasksClient.deleteTask(FOLLOWUP_QUEUE, taskName);
        } catch (error: unknown) {
            if ((error as { code?: number })?.code !== 5) throw error;
        }
    }
}
