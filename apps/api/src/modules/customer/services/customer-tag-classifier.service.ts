import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import { ConversationRepository } from '@app/modules/conversation/repository/repositories/conversation.repository';
import { MessageRepository } from '@app/modules/conversation/repository/repositories/message.repository';
import {
    CUSTOMER_TAG_CLASSIFIER_DEBOUNCE_MS,
    CUSTOMER_TAG_CLASSIFIER_QUEUE,
    CUSTOMER_TAG_CLASSIFIER_RERUN_MAX_DAYS,
    ENUM_CUSTOMER_TAG_CLASSIFIER_PROCESS,
} from '../constants/customer-tag-classifier.constant';

/**
 * Schedules the analytical Customer-tag classifier (#170).
 *
 * Two entry points:
 *  - `scheduleAfterMessage`: debounced 30-min window after each inbound message.
 *    Re-scheduling on a newer message replaces any pending task for the same
 *    conversation so we never run on a stale snapshot.
 *  - `scheduleOnResolved`: fires immediately when a conversation is resolved,
 *    again replacing any pending debounced job.
 *
 * `snapshotKey` is computed from the customer's latest message + status. The
 * processor re-checks it against the live conversation before classifying, so
 * a newer customer message between schedule and run makes it "stale" and it
 * is skipped. Bot and staff replies do not: they come seconds after the
 * customer's message and would skip every run.
 */
@Injectable()
export class CustomerTagClassifierService {
    private readonly logger = new Logger(CustomerTagClassifierService.name);

    constructor(
        private readonly cloudTasksClient: CloudTasksQueueClient,
        private readonly conversationRepository: ConversationRepository,
        private readonly messageRepository: MessageRepository
    ) {}

    /**
     * Build the snapshot key for a conversation. Two jobs scheduled for the
     * same (lastMessageAt, status) tuple are logically equivalent; if the
     * key drifts between schedule and run, the processor knows the snapshot
     * has moved on and bails out.
     */
    private buildSnapshotKey(
        lastMessageAt: Date | undefined,
        status: string
    ): string {
        const ts = lastMessageAt ? lastMessageAt.toISOString() : 'null';
        return `${ts}:${status}`;
    }

    private async resolveSnapshotKey(
        conversationId: string
    ): Promise<string | null> {
        const conv =
            await this.conversationRepository.findOneById(conversationId);
        if (!conv) return null;
        const latestInbound =
            await this.messageRepository.findLatestInbound(conversationId);
        return this.buildSnapshotKey(latestInbound?.dateSent, conv.status);
    }

    private async clearExisting(conversationId: string): Promise<void> {
        const pendingTasks = await this.cloudTasksClient.listTasks(
            CUSTOMER_TAG_CLASSIFIER_QUEUE
        );
        for (const task of pendingTasks ?? []) {
            const payload = task?.payload;
            if (
                !task ||
                typeof task.taskName !== 'string' ||
                !task.taskName ||
                !payload ||
                typeof payload !== 'object' ||
                Array.isArray(payload)
            ) {
                continue;
            }

            if (
                (payload as Record<string, unknown>).jobName ===
                    ENUM_CUSTOMER_TAG_CLASSIFIER_PROCESS.CLASSIFY &&
                (payload as Record<string, unknown>).conversationId ===
                    conversationId
            ) {
                await this.cloudTasksClient.deleteTask(
                    CUSTOMER_TAG_CLASSIFIER_QUEUE,
                    task.taskName
                );
            }
        }
    }

    private taskName(conversationId: string): string {
        return `classify-${conversationId}-${randomUUID()}`;
    }

    async scheduleAfterMessage(
        conversationId: string,
        _lastMessageAt: Date
    ): Promise<void> {
        const snapshotKey = await this.resolveSnapshotKey(conversationId);
        if (!snapshotKey) {
            this.logger.debug(
                `scheduleAfterMessage: conversation ${conversationId} not found`
            );
            return;
        }
        await this.clearExisting(conversationId);
        await this.cloudTasksClient.enqueue(
            CUSTOMER_TAG_CLASSIFIER_QUEUE,
            ENUM_CUSTOMER_TAG_CLASSIFIER_PROCESS.CLASSIFY,
            { conversationId, snapshotKey },
            {
                taskName: this.taskName(conversationId),
                scheduleTime: new Date(
                    Date.now() + CUSTOMER_TAG_CLASSIFIER_DEBOUNCE_MS
                ),
            }
        );
        this.logger.debug(
            `Scheduled classify (debounced 30m) conv=${conversationId} key=${snapshotKey}`
        );
    }

    async scheduleOnResolved(conversationId: string): Promise<void> {
        await this.scheduleNow(conversationId);
    }

    /** Runs the classifier now: a resolve, or the sweep catching up. */
    async scheduleNow(conversationId: string): Promise<void> {
        const snapshotKey = await this.resolveSnapshotKey(conversationId);
        if (!snapshotKey) {
            this.logger.debug(
                `scheduleNow: conversation ${conversationId} not found`
            );
            return;
        }
        await this.clearExisting(conversationId);
        await this.cloudTasksClient.enqueue(
            CUSTOMER_TAG_CLASSIFIER_QUEUE,
            ENUM_CUSTOMER_TAG_CLASSIFIER_PROCESS.CLASSIFY,
            { conversationId, snapshotKey },
            {
                taskName: this.taskName(conversationId),
                scheduleTime: new Date(),
            }
        );
        this.logger.debug(
            `Scheduled classify (immediate) conv=${conversationId} key=${snapshotKey}`
        );
    }

    /**
     * An admin runs the classifier again on every conversation a customer
     * wrote in since `since`, after an outage or a fix. Returns how many were
     * queued.
     */
    async rerunSince(since: Date): Promise<number> {
        const oldest =
            Date.now() - CUSTOMER_TAG_CLASSIFIER_RERUN_MAX_DAYS * 86_400_000;
        if (since.getTime() < oldest) {
            throw new BadRequestException({
                statusCode: 400,
                message: 'customerTagClassifier.error.rerunTooOld',
            });
        }
        const ids =
            await this.conversationRepository.findIdsWithCustomerMessageSince(
                since
            );
        let queued = 0;
        for (const id of ids) {
            try {
                await this.scheduleNow(id);
                queued++;
            } catch (error: unknown) {
                this.logger.warn(
                    `rerun: queue failed conv=${id}: ${(error as Error).message}`
                );
            }
        }
        this.logger.log(`rerun since ${since.toISOString()}: queued ${queued}`);
        return queued;
    }

    /** Exposed for the processor's idempotency check. */
    buildSnapshotKeyFor(
        lastMessageAt: Date | undefined,
        status: string
    ): string {
        return this.buildSnapshotKey(lastMessageAt, status);
    }
}
