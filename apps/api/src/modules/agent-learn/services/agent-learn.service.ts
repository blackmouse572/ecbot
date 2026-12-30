import { captureCaughtError } from '@app/app/utils/provider-failure.util';
import {
    BadRequestException,
    ConflictException,
    Inject,
    Injectable,
    Logger,
    NotFoundException,
    Optional,
    UnprocessableEntityException,
} from '@nestjs/common';
import {
    MikroORM,
    RequestContext,
    UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { buildExtractFields } from '@repo/agent-blueprint';
import { plainToInstance } from 'class-transformer';
import { MessageService } from '@app/common/message/services/message.service';
import {
    AI_USAGE_METER,
    AiUsageMeter,
    ENUM_AI_USAGE_SOURCE,
} from 'src/app/ai-usage-meter.interface';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { ChatbotRepository } from '@app/modules/chatbot/repository/repositories/chatbot.repository';
import { parseWireTokenUsage } from '@app/modules/chatbot/interfaces/token-usage-wire.interface';
import {
    NotificationPriority,
    NotificationType,
} from '@app/modules/notification/enums/notification.enum';
import { NotificationService } from '@app/modules/notification/services/notification.service';
import { PlatformAdapterRegistry } from '@app/modules/platform/services/platform-adapter.registry';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import {
    AGENT_LEARN_DAYS,
    AGENT_LEARN_DEFAULT_CHATS,
    AGENT_LEARN_GREETING_BRIEF,
    AGENT_LEARN_KEEP_DAYS,
    AGENT_LEARN_MAX_SOURCES,
    AGENT_LEARN_QUEUE,
    AGENT_LEARN_STALE_MS,
    ENUM_AGENT_LEARN_PROCESS,
} from '../constants/agent-learn.constant';
import { AgentLearnRunResponseDto } from '../dtos/response/agent-learn.run.response.dto';
import {
    ENUM_AGENT_LEARN_ERROR,
    ENUM_AGENT_LEARN_RUN_STATUS,
    ENUM_AGENT_LEARN_STEP,
} from '../enums/agent-learn.enum';
import { ENUM_AGENT_LEARN_STATUS_CODE_ERROR } from '../enums/agent-learn.status-code.enum';
import type {
    IAgentLearnAiEvent,
    IAgentLearnDraft,
    IAgentLearnSource,
} from '../interfaces/agent-learn.interface';
import {
    LEARN_CHAT_LIMIT,
    LearnChatLimit,
} from '../interfaces/learn-chat-limit.interface';
import { AgentLearnRunEntity } from '../repository/entities/agent-learn-run.entity';
import { AgentLearnRunRepository } from '../repository/repositories/agent-learn-run.repository';
import {
    buildLearnQuestions,
    ILearnSourceRead,
    lineSource,
    trimLearnSample,
} from '../utils/learn-sample.util';
import { AgentLearnAiService } from './agent-learn-ai.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const AI_STEPS = new Set<string>([
    ENUM_AGENT_LEARN_STEP.CHOOSE,
    ENUM_AGENT_LEARN_STEP.EXTRACT,
    ENUM_AGENT_LEARN_STEP.CHECK,
    ENUM_AGENT_LEARN_STEP.ESCALATE,
    ENUM_AGENT_LEARN_STEP.WRITE,
]);

/**
 * The agent builder learns a shop from the channels its owner picks, in the
 * background (ADR-less, see the learn-from-channels plan): `start` saves a
 * run and queues it, the owner can close the builder, and `run` (a Cloud
 * Task on its own queue) reads the channels, trims the sample, streams apps/ai
 * `/decision/learn`, meters each step with its own model, saves the draft and
 * rings the bell. The app polls `get` while the builder is open.
 */
@Injectable()
export class AgentLearnService {
    private readonly logger = new Logger(AgentLearnService.name);

    constructor(
        private readonly orm: MikroORM,
        private readonly repository: AgentLearnRunRepository,
        private readonly accountRepository: AccountRepository,
        private readonly chatbotRepository: ChatbotRepository,
        private readonly registry: PlatformAdapterRegistry,
        private readonly ai: AgentLearnAiService,
        private readonly cloudTasks: CloudTasksQueueClient,
        private readonly notificationService: NotificationService,
        private readonly messageService: MessageService,
        @Optional()
        @Inject(AI_USAGE_METER)
        private readonly meter?: AiUsageMeter,
        @Optional()
        @Inject(LEARN_CHAT_LIMIT)
        private readonly chatLimit?: LearnChatLimit
    ) {}

    /** Start learning from `accountIds`; none picked means the channel the builder was opened from. */
    async start(
        workspaceId: string,
        userId: string,
        accountIds: string[] | undefined,
        fromAccountId?: string,
        agentName?: string
    ): Promise<AgentLearnRunResponseDto> {
        const picked = [
            ...new Set(
                accountIds?.length
                    ? accountIds
                    : fromAccountId
                      ? [fromAccountId]
                      : []
            ),
        ].slice(0, AGENT_LEARN_MAX_SOURCES);
        const accounts =
            await this.accountRepository.findByWorkspace(workspaceId);
        const byId = new Map(accounts.map(a => [a.id, a]));
        if (!picked.length || picked.some(id => !byId.has(id))) {
            throw new BadRequestException({
                statusCode: ENUM_AGENT_LEARN_STATUS_CODE_ERROR.NO_CHANNEL,
                message: 'agentBuilder.learn.error.noChannel',
            });
        }
        if (picked.some(id => !this.canRead(byId.get(id)))) {
            throw new BadRequestException({
                statusCode:
                    ENUM_AGENT_LEARN_STATUS_CODE_ERROR.CHANNEL_UNSUPPORTED,
                message: 'agentBuilder.learn.error.channelUnsupported',
            });
        }
        const active = await this.repository.findActive(workspaceId);
        if (active && this.isStale(active)) {
            // Its worker died (or the task was never delivered): free the slot.
            active.status = ENUM_AGENT_LEARN_RUN_STATUS.FAILED;
            active.error = ENUM_AGENT_LEARN_ERROR.AI_FAILED;
            active.finishedAt = new Date();
            await this.repository.flush();
        } else if (active) {
            throw new ConflictException({
                statusCode: ENUM_AGENT_LEARN_STATUS_CODE_ERROR.IN_PROGRESS,
                message: 'agentBuilder.learn.error.inProgress',
            });
        }
        const budget = (await this.meter?.check(workspaceId)) ?? {
            allowed: true,
        };
        if (!budget.allowed) {
            throw new UnprocessableEntityException({
                statusCode: ENUM_AGENT_LEARN_STATUS_CODE_ERROR.NO_TOKENS,
                message: 'agentBuilder.learn.error.noTokens',
            });
        }

        const run = await this.repository
            .createQueued({
                workspaceId,
                userId,
                accountIds: picked,
                chatsPerChannel:
                    (await this.chatLimit?.getChatsPerChannel(workspaceId)) ??
                    AGENT_LEARN_DEFAULT_CHATS,
                agentName: agentName?.trim() || null,
            })
            .catch((err: unknown) => {
                // Two starts at once: the one-active-run index lets one in.
                if (err instanceof UniqueConstraintViolationException) {
                    throw new ConflictException({
                        statusCode:
                            ENUM_AGENT_LEARN_STATUS_CODE_ERROR.IN_PROGRESS,
                        message: 'agentBuilder.learn.error.inProgress',
                    });
                }
                throw err;
            });
        try {
            await this.schedule(run.id);
        } catch (err: unknown) {
            run.status = ENUM_AGENT_LEARN_RUN_STATUS.FAILED;
            run.error = ENUM_AGENT_LEARN_ERROR.AI_FAILED;
            run.finishedAt = new Date();
            await this.repository.flush();
            throw err;
        }
        return this.mapGet(run);
    }

    async get(
        workspaceId: string,
        id: string
    ): Promise<AgentLearnRunResponseDto> {
        return this.mapGet(await this.findOrFail(workspaceId, id, true));
    }

    /** Runs the agent list shows as cards: working, or a draft not yet used. */
    async listOpen(workspaceId: string): Promise<AgentLearnRunResponseDto[]> {
        const runs = await this.repository.findOpen(workspaceId);
        return runs.map(run => this.mapGet(run));
    }

    /** Stop a run (Dừng học) or drop a draft. Tokens already spent stay counted. */
    async cancel(
        workspaceId: string,
        id: string
    ): Promise<AgentLearnRunResponseDto> {
        const run = await this.findOrFail(workspaceId, id);
        if (run.status !== ENUM_AGENT_LEARN_RUN_STATUS.FAILED) {
            run.status = ENUM_AGENT_LEARN_RUN_STATUS.CANCELLED;
            run.finishedAt ??= new Date();
            await this.repository.flush();
        }
        return this.mapGet(run);
    }

    /**
     * The builder made an agent from this run's draft: opening the run again
     * (bell, agent list) opens that agent, not a second draft.
     */
    async linkChatbot(
        workspaceId: string,
        id: string,
        chatbotId: string
    ): Promise<AgentLearnRunResponseDto> {
        const run = await this.findOrFail(workspaceId, id, true);
        // Only a finished draft becomes an agent; a working run keeps its card.
        if (run.status !== ENUM_AGENT_LEARN_RUN_STATUS.DONE) {
            throw new NotFoundException({
                statusCode: ENUM_AGENT_LEARN_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'agentBuilder.learn.error.notFound',
            });
        }
        const chatbot = await this.chatbotRepository.findOne({
            id: chatbotId,
            workspace: workspaceId,
            deletedAt: null,
        });
        if (!chatbot) {
            throw new NotFoundException({
                statusCode:
                    ENUM_AGENT_LEARN_STATUS_CODE_ERROR.CHATBOT_NOT_FOUND,
                message: 'agentBuilder.learn.error.chatbotNotFound',
            });
        }
        run.chatbot = chatbot;
        await this.repository.flush();
        return this.mapGet(run);
    }

    /** The queue job. Safe to run twice: only a queued, or a dead running, run starts. */
    async run(id: string): Promise<void> {
        const staleBefore = new Date(Date.now() - AGENT_LEARN_STALE_MS);
        if (!(await this.repository.claimForJob(id, staleBefore))) return;
        const run = await this.repository.findForJob(id);
        if (!run) return;

        try {
            const { reads, sources } = await this.readSources(run);
            run.sources = sources;
            const sample = trimLearnSample(reads);
            for (const s of sources) s.chats = sample.chats[s.accountId] ?? 0;
            if (!sample.sources.some(s => s.messages.length)) {
                await this.finish(run, ENUM_AGENT_LEARN_ERROR.NOTHING_READ);
                return;
            }
            await this.repository.flush();

            let result: IAgentLearnAiEvent['result'] | undefined;
            for await (const event of this.ai.learn({
                sources: sample.sources,
                questions: buildLearnQuestions(sample.sources),
                fields: buildExtractFields(),
                greeting: AGENT_LEARN_GREETING_BRIEF,
            })) {
                if (event.type === 'usage' && event.usage) {
                    await this.recordUsage(run, event.usage);
                } else if (
                    event.type === 'step' &&
                    event.status === 'running' &&
                    event.step &&
                    AI_STEPS.has(event.step)
                ) {
                    if (await this.isCancelled(run.id)) return;
                    run.step = event.step as ENUM_AGENT_LEARN_STEP;
                    await this.repository.flush();
                } else if (event.type === 'result') {
                    result = event.result;
                }
            }
            if (await this.isCancelled(run.id)) return;
            if (!result) {
                await this.finish(run, ENUM_AGENT_LEARN_ERROR.AI_FAILED);
                return;
            }
            run.draft = this.toDraft(result, sample.sources);
            await this.finish(run);
        } catch (err: unknown) {
            this.logger.warn(
                `learn run ${run.id} failed: ${(err as Error).message}`
            );
            // A cancel that landed while apps/ai was working stays a cancel.
            if (await this.isCancelled(run.id)) return;
            await this.finish(run, ENUM_AGENT_LEARN_ERROR.AI_FAILED);
        }
    }

    /** Runs older than AGENT_LEARN_KEEP_DAYS go: their drafts hold the shop's quotes. */
    async deleteExpired(now = new Date()): Promise<number> {
        return this.repository.deleteCreatedBefore(
            new Date(now.getTime() - AGENT_LEARN_KEEP_DAYS * DAY_MS)
        );
    }

    mapGet(run: AgentLearnRunEntity): AgentLearnRunResponseDto {
        return plainToInstance(
            AgentLearnRunResponseDto,
            {
                ...run,
                draft:
                    run.status === ENUM_AGENT_LEARN_RUN_STATUS.DONE
                        ? run.draft
                        : undefined,
                // A deleted agent no longer stands for the draft.
                chatbotId:
                    run.chatbot && !run.chatbot.deletedAt
                        ? run.chatbot.id
                        : null,
            },
            { excludeExtraneousValues: true }
        );
    }

    /** A queued run never picked up, or a running one whose worker died. */
    private isStale(run: AgentLearnRunEntity): boolean {
        const since = run.startedAt ?? run.createdAt;
        return Date.now() - since.getTime() > AGENT_LEARN_STALE_MS;
    }

    private canRead(account: AccountEntity | undefined): boolean {
        return Boolean(
            account &&
            this.registry.has(account.type) &&
            this.registry.get(account.type).readForLearning
        );
    }

    private async readSources(run: AgentLearnRunEntity): Promise<{
        reads: ILearnSourceRead[];
        sources: IAgentLearnSource[];
    }> {
        const accounts = await this.accountRepository.findByWorkspace(
            run.workspace.id
        );
        const byId = new Map(accounts.map(a => [a.id, a]));
        const since = new Date(Date.now() - AGENT_LEARN_DAYS * DAY_MS);
        const reads: ILearnSourceRead[] = [];
        const sources: IAgentLearnSource[] = [];
        for (const id of run.accountIds) {
            const account = byId.get(id);
            if (!account || !this.canRead(account)) continue;
            const source: IAgentLearnSource = {
                accountId: id,
                name: account.name,
                platform: account.type,
                profileLines: 0,
                chats: 0,
                failed: false,
            };
            try {
                const read = await this.registry.get(account.type)
                    .readForLearning!(account, {
                    since,
                    maxChats: run.chatsPerChannel,
                });
                source.profileLines = read.profile.length;
                reads.push({
                    accountId: id,
                    name: account.name,
                    platform: account.type,
                    read,
                });
            } catch (err: unknown) {
                this.logger.warn(
                    `learn run ${run.id}: channel ${id} unreadable: ${(err as Error).message}`
                );
                // The owner only sees "nothing read"; keep the platform's reason.
                captureCaughtError(err, {
                    tags: { feature: 'agent_learn', platform: account.type },
                    extra: { learnRunId: run.id, accountId: id },
                    route: `learn ${account.type}`,
                    workspaceId: run.workspace.id,
                });
                source.failed = true;
            }
            sources.push(source);
        }
        return { reads, sources };
    }

    private toDraft(
        result: NonNullable<IAgentLearnAiEvent['result']>,
        sources: { id: string }[]
    ): IAgentLearnDraft {
        const facts: IAgentLearnDraft['facts'] = {};
        for (const [fieldId, fact] of Object.entries(result.facts ?? {})) {
            const from = lineSource(fact.message_id, sources);
            if (!from) continue;
            facts[fieldId] = {
                value: fact.value,
                quote: fact.quote,
                source: from.source,
                accountId: from.accountId,
                escalated: Boolean(fact.escalated),
            };
        }
        return {
            answers: result.answers ?? {},
            facts,
            greeting: result.greeting ?? '',
            escalated: result.escalated ?? [],
        };
    }

    private async finish(
        run: AgentLearnRunEntity,
        error?: ENUM_AGENT_LEARN_ERROR
    ): Promise<void> {
        run.status = error
            ? ENUM_AGENT_LEARN_RUN_STATUS.FAILED
            : ENUM_AGENT_LEARN_RUN_STATUS.DONE;
        run.error = error ?? null;
        run.finishedAt = new Date();
        await this.repository.flush();
        await this.notify(run);
    }

    private async isCancelled(id: string): Promise<boolean> {
        return this.repository.exists({
            id,
            status: ENUM_AGENT_LEARN_RUN_STATUS.CANCELLED,
        });
    }

    private async recordUsage(
        run: AgentLearnRunEntity,
        usage: NonNullable<IAgentLearnAiEvent['usage']>
    ): Promise<void> {
        const delta = parseWireTokenUsage(usage.usage);
        if (!delta) return;
        await this.meter
            ?.record({
                workspaceId: run.workspace.id,
                usage: delta,
                source: ENUM_AI_USAGE_SOURCE.AGENT_BUILDER,
                model: usage.model,
            })
            .catch((err: unknown) =>
                this.logger.warn(`learn usage not recorded: ${String(err)}`)
            );
    }

    /** Never throws: the bell is a nicety on top of the saved run. */
    private async notify(run: AgentLearnRunEntity): Promise<void> {
        const recipient = run.createdBy?.id;
        if (!recipient) return;
        const done = run.status === ENUM_AGENT_LEARN_RUN_STATUS.DONE;
        const key = done
            ? 'agentBuilder.learn.notification.done'
            : 'agentBuilder.learn.notification.failed';
        const names = (run.sources ?? []).map(s => s.name).join(', ');
        try {
            await this.notificationService.create({
                title: this.messageService.setMessage(`${key}.title`),
                message: this.messageService.setMessage(`${key}.message`, {
                    properties: {
                        channels: names,
                        facts: Object.keys(run.draft?.facts ?? {}).length,
                    },
                }),
                type: done ? NotificationType.SUCCESS : NotificationType.ERROR,
                priority: NotificationPriority.MEDIUM,
                recipient,
                metadata: {
                    actionUrl: `/${run.workspace.slug}/chatbot/create?learnRun=${run.id}`,
                    actionText: this.messageService.setMessage(
                        `${key}.actionText`
                    ),
                    data: { learnRunId: run.id, kind: 'AGENT_LEARN' },
                },
            });
        } catch (err: unknown) {
            this.logger.error(
                `learn notification failed run=${run.id}: ${String(err)}`
            );
        }
    }

    private async findOrFail(
        workspaceId: string,
        id: string,
        withDraft = false
    ): Promise<AgentLearnRunEntity> {
        const run = await this.repository.findInWorkspace(
            workspaceId,
            id,
            withDraft
        );
        if (!run) {
            throw new NotFoundException({
                statusCode: ENUM_AGENT_LEARN_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'agentBuilder.learn.error.notFound',
            });
        }
        return run;
    }

    private async schedule(id: string): Promise<void> {
        if (!this.cloudTasks.isConfigured()) {
            // Self-host or local dev without the emulator: run in-process, in
            // its own EntityManager context as a Cloud Task request would.
            setImmediate(() => {
                RequestContext.create(this.orm.em, () => this.run(id)).catch(
                    err =>
                        this.logger.error(
                            `learn run ${id} failed inline: ${(err as Error).message}`
                        )
                );
            });
            return;
        }
        await this.cloudTasks.enqueue(
            AGENT_LEARN_QUEUE,
            ENUM_AGENT_LEARN_PROCESS.RUN,
            { learnRunId: id },
            { taskName: `agent-learn-${id}` }
        );
    }
}
