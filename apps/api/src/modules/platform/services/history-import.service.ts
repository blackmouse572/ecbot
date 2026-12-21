import { ENUM_ACCOUNT_HISTORY_IMPORT_STATUS } from '@app/modules/account/enums/account-history-import.enum';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '@app/modules/account/enums/account.status-code.enum';
import { AccountHistoryImportEntity } from '@app/modules/account/repository/entities/account-history-import.entity';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountHistoryImportRepository } from '@app/modules/account/repository/repositories/account-history-import.repository';
import { CustomerService } from '@app/modules/customer/services/customer.service';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import { MikroORM, RequestContext } from '@mikro-orm/core';
import {
    BadRequestException,
    ConflictException,
    HttpException,
    Injectable,
    Logger,
} from '@nestjs/common';
import {
    GRAPH_RATE_LIMIT_ERROR_CODES,
    ENUM_HISTORY_IMPORT_PROCESS,
    HISTORY_IMPORT_CHUNK_SIZE,
    HISTORY_IMPORT_MAX_FAILURES,
    HISTORY_IMPORT_QUEUE,
    HISTORY_IMPORT_QUEUED_POLL_MS,
    HISTORY_IMPORT_RATE_LIMIT_DELAY_MS,
    HISTORY_IMPORT_RETRY_DELAY_MS,
    HISTORY_IMPORT_WAIT_FAST_FOR_MS,
    HISTORY_IMPORT_WAIT_GIVE_UP_MS,
    HISTORY_IMPORT_WAIT_POLL_MS,
    HISTORY_IMPORT_WAIT_SLOW_POLL_MS,
} from '../constants/history-import.constant';
import { PlatformAdapter } from '../adapters/platform-adapter.base';
import { MessageProcessorService } from './message-processor.service';
import { PlatformAdapterRegistry } from './platform-adapter.registry';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Still going: a new import may not replace it. */
const ACTIVE_STATUSES = new Set([
    ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.WAITING_AGENT,
    ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.QUEUED,
    ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.RUNNING,
    ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.PAUSED,
]);

type HistoryAdapter = PlatformAdapter &
    Required<
        Pick<PlatformAdapter, 'listHistoryConversations' | 'fetchHistoryEvents'>
    >;

/**
 * Imports a channel's old conversations, chosen when it is connected. Runs as
 * a chain of Cloud Tasks on its own history-import queue, one chunk of
 * conversations each, with its progress on AccountHistoryImportEntity. A
 * workspace imports one channel at a time: the others wait as QUEUED, so
 * connecting many Pages at once cannot flood Redis and Postgres.
 *
 * Every message goes through MessageProcessorService as replayed history
 * (ADR-0009): stored, dated by when it was said, never answered. Nothing is
 * stored before the channel has an agent, so the import waits for one.
 * New senders count toward the plan's customer limit: the import stops,
 * keeping what it has, at the first conversation that would pass it.
 */
@Injectable()
export class HistoryImportService {
    private readonly logger = new Logger(HistoryImportService.name);

    constructor(
        private readonly orm: MikroORM,
        private readonly repository: AccountHistoryImportRepository,
        private readonly registry: PlatformAdapterRegistry,
        private readonly messageProcessor: MessageProcessorService,
        private readonly customerService: CustomerService,
        private readonly cloudTasks: CloudTasksQueueClient
    ) {}

    /** Choose (or choose again) to import `days` of the channel's history. */
    async start(
        account: AccountEntity,
        days: number
    ): Promise<AccountHistoryImportEntity> {
        if (!this.historyAdapter(account)) {
            throw new BadRequestException({
                statusCode:
                    ENUM_ACCOUNT_STATUS_CODE_ERROR.HISTORY_IMPORT_UNSUPPORTED,
                message: 'account.error.historyImportUnsupported',
            });
        }

        const existing = await this.repository.findByAccount(account.id);
        if (existing && ACTIVE_STATUSES.has(existing.status)) {
            throw new ConflictException({
                statusCode:
                    ENUM_ACCOUNT_STATUS_CODE_ERROR.HISTORY_IMPORT_IN_PROGRESS,
                message: 'account.error.historyImportInProgress',
            });
        }

        const now = new Date();
        const fresh = {
            status: ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.WAITING_AGENT,
            days,
            since: new Date(now.getTime() - days * DAY_MS),
            conversationIds: null,
            total: null,
            done: 0,
            messages: 0,
            newCustomers: 0,
            failures: 0,
            startedAt: null,
            finishedAt: null,
            lastError: null,
        };
        let historyImport: AccountHistoryImportEntity;
        if (existing) {
            Object.assign(existing, fresh);
            // The wait for an agent is counted from here.
            existing.createdAt = now;
            await this.repository.flush();
            historyImport = existing;
        } else {
            historyImport = await this.repository.create({
                ...fresh,
                account,
            } as Partial<AccountHistoryImportEntity>);
        }

        try {
            await this.schedule(historyImport.id, 0);
        } catch (err) {
            // Never leave an import "waiting" with no task behind it.
            await this.finish(
                historyImport,
                ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.FAILED,
                'could not queue the first step'
            );
            throw err;
        }
        return historyImport;
    }

    /**
     * One step of the import: wait for an agent, list the conversations, or
     * import the next chunk of them, then schedule the next step. Safe to run
     * twice: messages are stored by their platform id, and the cursor only
     * moves after a conversation is fully stored.
     */
    async runChunk(historyImportId: string): Promise<void> {
        const job = await this.repository.findForJob(historyImportId);
        if (!job || !ACTIVE_STATUSES.has(job.status)) return;

        const account = job.account;
        const adapter = this.historyAdapter(account);
        if (account.deletedAt || !adapter) {
            await this.finish(
                job,
                ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.FAILED,
                'channel removed'
            );
            return;
        }

        const chatbot =
            account.chatbot && !account.chatbot.deletedAt
                ? account.chatbot
                : null;
        if (!chatbot) {
            await this.waitForAgent(job);
            return;
        }

        if (
            job.status === ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.WAITING_AGENT ||
            job.status === ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.QUEUED
        ) {
            const claimed = await this.repository.claimWorkspaceSlot(
                job,
                chatbot.workspace.id
            );
            if (!claimed) {
                await this.schedule(job.id, HISTORY_IMPORT_QUEUED_POLL_MS);
                return;
            }
        } else if (job.status !== ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.RUNNING) {
            // Paused on a rate limit: it kept its slot and resumes.
            job.status = ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.RUNNING;
        }

        try {
            if (!job.conversationIds) {
                const ids = await adapter.listHistoryConversations(
                    account,
                    job.since
                );
                job.conversationIds = ids;
                job.total = ids.length;
                await this.repository.flush();
            }

            const ids = job.conversationIds;
            const end = Math.min(
                job.done + HISTORY_IMPORT_CHUNK_SIZE,
                ids.length
            );
            while (job.done < end) {
                const outcome = await this.importConversation(
                    job,
                    adapter,
                    account,
                    chatbot.workspace.id,
                    ids[job.done]
                );
                if (outcome === 'full') {
                    await this.finish(
                        job,
                        ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.FULL
                    );
                    return;
                }
                job.done++;
                job.failures = 0;
                await this.repository.flush();
            }

            if (job.done >= ids.length) {
                await this.finish(job, ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.DONE);
                return;
            }
            await this.schedule(job.id, 0);
        } catch (err: unknown) {
            await this.recover(job, err);
        }
    }

    /**
     * Store one conversation. 'full' when its customer is new and the plan
     * has no room left for them; nothing of it is stored then.
     */
    private async importConversation(
        job: AccountHistoryImportEntity,
        adapter: HistoryAdapter,
        account: AccountEntity,
        workspaceId: string,
        conversationId: string
    ): Promise<'stored' | 'full'> {
        let events;
        try {
            events = await adapter.fetchHistoryEvents(
                account,
                conversationId,
                job.since
            );
        } catch (err: unknown) {
            // A rate limit pauses the whole import; anything else is this one
            // conversation (deleted, or one Graph won't read): skip it.
            if (isRateLimited(err)) throw err;
            this.logger.warn(
                `history import ${job.id}: skip conversation ${conversationId}: ${(err as Error).message}`
            );
            return 'stored';
        }

        const senderId = events[0]?.senderId;
        if (!senderId) return 'stored';

        const known = await this.customerService.findCustomerId(
            workspaceId,
            account.type,
            senderId
        );
        if (
            !known &&
            (await this.customerService.isAtCustomerLimit(workspaceId))
        ) {
            return 'full';
        }

        for (const event of events) {
            await this.messageProcessor.process({ ...event, replayed: true });
        }

        if (
            !known &&
            (await this.customerService.findCustomerId(
                workspaceId,
                account.type,
                senderId
            ))
        ) {
            job.newCustomers++;
        }
        job.messages += events.length;
        return 'stored';
    }

    private async waitForAgent(job: AccountHistoryImportEntity): Promise<void> {
        job.status = ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.WAITING_AGENT;
        await this.repository.flush();

        const waited = Date.now() - job.createdAt.getTime();
        // Past the limit it ends, so choosing it again restarts it.
        if (waited >= HISTORY_IMPORT_WAIT_GIVE_UP_MS) {
            await this.finish(
                job,
                ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.FAILED,
                'no agent was linked to the channel'
            );
            return;
        }
        await this.schedule(
            job.id,
            waited < HISTORY_IMPORT_WAIT_FAST_FOR_MS
                ? HISTORY_IMPORT_WAIT_POLL_MS
                : HISTORY_IMPORT_WAIT_SLOW_POLL_MS
        );
    }

    private async recover(
        job: AccountHistoryImportEntity,
        err: unknown
    ): Promise<void> {
        const message = (err as Error)?.message ?? String(err);
        job.lastError = message.slice(0, 500);

        if (isRateLimited(err)) {
            job.status = ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.PAUSED;
            await this.repository.flush();
            await this.schedule(job.id, HISTORY_IMPORT_RATE_LIMIT_DELAY_MS);
            return;
        }

        job.failures++;
        this.logger.warn(
            `history import ${job.id} failed (${job.failures}/${HISTORY_IMPORT_MAX_FAILURES}): ${message}`
        );
        if (job.failures >= HISTORY_IMPORT_MAX_FAILURES) {
            await this.finish(job, ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.FAILED);
            return;
        }
        await this.repository.flush();
        await this.schedule(job.id, HISTORY_IMPORT_RETRY_DELAY_MS);
    }

    private async finish(
        job: AccountHistoryImportEntity,
        status: ENUM_ACCOUNT_HISTORY_IMPORT_STATUS,
        reason?: string
    ): Promise<void> {
        job.status = status;
        job.finishedAt = new Date();
        if (reason) job.lastError = reason;
        await this.repository.flush();
    }

    private async schedule(id: string, delayMs: number): Promise<void> {
        if (!this.cloudTasks.isConfigured()) {
            // Local dev without the emulator: run in-process, in its own
            // EntityManager context as a Cloud Task request would have.
            setTimeout(() => {
                RequestContext.create(this.orm.em, () =>
                    this.runChunk(id)
                ).catch(err =>
                    this.logger.error(
                        `history import ${id} failed inline: ${(err as Error).message}`
                    )
                );
            }, delayMs);
            return;
        }
        await this.cloudTasks.enqueue(
            HISTORY_IMPORT_QUEUE,
            ENUM_HISTORY_IMPORT_PROCESS.RUN_CHUNK,
            { historyImportId: id },
            delayMs > 0 ? { scheduleTime: new Date(Date.now() + delayMs) } : {}
        );
    }

    private historyAdapter(account: AccountEntity): HistoryAdapter | null {
        if (!this.registry.has(account.type)) return null;
        const adapter = this.registry.get(account.type);
        return adapter.listHistoryConversations && adapter.fetchHistoryEvents
            ? (adapter as HistoryAdapter)
            : null;
    }
}

/** The platform said "too many calls" (HTTP 429, or a Graph rate-limit code). */
function isRateLimited(err: unknown): boolean {
    if (!(err instanceof HttpException)) return false;
    const body = err.getResponse() as {
        upstreamStatus?: number;
        platformError?: { error?: { code?: number } };
    };
    if (body?.upstreamStatus === 429) return true;
    const code = body?.platformError?.error?.code;
    return code !== undefined && GRAPH_RATE_LIMIT_ERROR_CODES.has(code);
}
