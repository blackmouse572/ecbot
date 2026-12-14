import { ContextualCron } from '@app/common/database/decorators/contextual-cron.decorator';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { MikroORM } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { RECONCILE_LOOKBACK_SECONDS } from '../constants/inbound-reconciliation.constant';
import { InboundInboxService } from '../services/inbound-inbox.service';
import { InboundDropReporterService } from '../services/inbound-drop-reporter.service';
import {
    ENUM_INBOUND_DROP,
    WEBHOOK_MISSED_MIN_AGE_MS,
} from '../constants/inbound-drop.constant';
import { PlatformWebhookEvent } from '../interfaces/platform-adapter.interface';
import { PlatformAdapterRegistry } from '../services/platform-adapter.registry';

@Injectable()
export class InboundReconciliationScheduler {
    private readonly logger = new Logger(InboundReconciliationScheduler.name);

    constructor(
        private readonly accountRepository: AccountRepository,
        private readonly registry: PlatformAdapterRegistry,
        private readonly inbox: InboundInboxService,
        private readonly drops: InboundDropReporterService,
        private readonly orm: MikroORM,
        private readonly failover: RedisFailoverService
    ) {}

    /**
     * Pauses while Redis is failing: the enqueue markers that keep this sweep
     * from re-enqueuing the last 25 h every hour would then be per-instance
     * memory, so every instance would flood Cloud Tasks. One failed call is
     * often a late reply on this throttled background CPU, so the sweep waits
     * out the skip window once and goes on; it stops only if Redis still
     * fails after that. The next sweep covers the same 25 h.
     */
    @ContextualCron(CronExpression.EVERY_HOUR)
    async handleReconcile(): Promise<void> {
        let waited = false;
        const redisAnswers = async (): Promise<boolean> => {
            if (!this.failover.skipping) {
                waited = false;
                return true;
            }
            if (waited) {
                this.logger.warn('Reconciliation sweep stopped: Redis is down');
                return false;
            }
            this.logger.warn(
                'Reconciliation sweep paused: a Redis call failed, retrying after the pause'
            );
            waited = true;
            await this.failover.waitForRetry();
            // Another call on this instance may have failed meanwhile.
            if (!this.failover.skipping) return true;
            this.logger.warn('Reconciliation sweep stopped: Redis is down');
            return false;
        };

        if (!(await redisAnswers())) return;
        const lookback = new Date(
            Date.now() - RECONCILE_LOOKBACK_SECONDS * 1000
        );
        const accounts = await this.accountRepository.findAllActive();

        this.logger.log(
            `Reconciliation sweep: ${accounts.length} accounts, lookback=${lookback.toISOString()}`
        );

        for (const account of accounts) {
            if (!this.registry.has(account.type)) continue;
            const adapter = this.registry.get(account.type);
            if (!adapter.reconcile) continue;

            try {
                const events = await adapter.reconcile(account, lookback);
                this.logger.debug(
                    `account=${account.id} type=${account.type} events=${events.length}`
                );
                let missed = 0;
                for (const event of events) {
                    if (!(await redisAnswers())) return;
                    try {
                        // Replayed history is imported, never answered (ADR-0009).
                        const result = await this.inbox.accept(account.type, {
                            ...event,
                            replayed: true,
                        });
                        if (
                            result === 'accepted' &&
                            this.webhookShouldHaveDelivered(event, account)
                        ) {
                            missed++;
                        }
                    } catch (err) {
                        await this.drops.report({
                            reason: ENUM_INBOUND_DROP.ENQUEUE_FAILED,
                            level: 'error',
                            platform: account.type,
                            accountId: account.id,
                            externalMessageId: event.externalMessageId,
                            detail: (err as Error).message,
                        });
                    }
                }
                if (missed > 0) {
                    await this.drops.report({
                        reason: ENUM_INBOUND_DROP.WEBHOOK_MISSED,
                        platform: account.type,
                        accountId: account.id,
                        workspaceId: account.workspace?.id,
                        detail: `${missed} messages`,
                    });
                }
            } catch (err) {
                this.logger.warn(
                    `reconcile failed account=${account.id}: ${(err as Error).message}`
                );
            }
        }
    }

    /**
     * A customer message reconciliation had to import although the webhook
     * should have brought it: sent after the account row was created, and old
     * enough that it is not simply still on its way. Page-sent messages don't
     * count, since echo webhooks may not be subscribed.
     *
     * Caveat: relinking a page revives its row and keeps the first
     * `createdAt`, so messages sent while it was unlinked can be reported
     * once, on the first sweep after the relink.
     */
    private webhookShouldHaveDelivered(
        event: PlatformWebhookEvent,
        account: AccountEntity
    ): boolean {
        if (event.kind !== 'message') return false;
        const sentAt = event.timestamp.getTime();
        return (
            sentAt <= Date.now() - WEBHOOK_MISSED_MIN_AGE_MS &&
            (!account.createdAt || sentAt >= account.createdAt.getTime())
        );
    }
}
