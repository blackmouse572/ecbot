import { ContextualCron } from '@app/common/database/decorators/contextual-cron.decorator';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { MikroORM } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import {
    RECONCILE_LOOKBACK_SECONDS,
    RECONCILE_OVERLAP_SECONDS,
} from '../constants/inbound-reconciliation.constant';
import { InboundInboxService } from '../services/inbound-inbox.service';
import { InboundDropReporterService } from '../services/inbound-drop-reporter.service';
import { InboundReconcileStateService } from '../services/inbound-reconcile-state.service';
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
        private readonly state: InboundReconcileStateService,
        private readonly orm: MikroORM
    ) {}

    @ContextualCron(CronExpression.EVERY_HOUR)
    async handleReconcile(): Promise<void> {
        // The cron fires on every instance; one sweep an hour is enough.
        if (!(await this.state.claimSweep())) return;

        const sweptAt = new Date();
        const floor = sweptAt.getTime() - RECONCILE_LOOKBACK_SECONDS * 1000;
        // Channels without an agent are skipped: nothing would answer what
        // the sweep finds, and a big unattended page costs a Redis claim per
        // message per sweep.
        const accounts = await this.accountRepository.findAllActiveWithAgent();

        this.logger.log(`Reconciliation sweep: ${accounts.length} accounts`);

        for (const account of accounts) {
            if (!this.registry.has(account.type)) continue;
            const adapter = this.registry.get(account.type);
            if (!adapter.reconcile) continue;

            // Read only what came in since this account's last sweep (with an
            // overlap), never further back than the platform retry window.
            const last = await this.state.lastSweptAt(account.id);
            const lookback = new Date(
                last
                    ? Math.max(
                          floor,
                          last.getTime() - RECONCILE_OVERLAP_SECONDS * 1000
                      )
                    : floor
            );

            try {
                // Graph's `since` is a hint, not a guarantee: drop anything older.
                const events = (
                    await adapter.reconcile(account, lookback)
                ).filter(
                    event => event.timestamp.getTime() >= lookback.getTime()
                );
                this.logger.debug(
                    `account=${account.id} type=${account.type} events=${events.length}`
                );
                let missed = 0;
                for (const event of events) {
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
                await this.state.markSwept(account.id, sweptAt);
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
