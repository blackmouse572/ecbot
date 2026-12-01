import { ContextualCron } from '@app/common/database/decorators/contextual-cron.decorator';
import { ConversationRepository } from '@app/modules/conversation/repository/repositories/conversation.repository';
import { MikroORM } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import {
    CUSTOMER_TAG_CLASSIFIER_DEBOUNCE_MS,
    CUSTOMER_TAG_CLASSIFIER_SWEEP_LIMIT,
    CUSTOMER_TAG_CLASSIFIER_SWEEP_LOOKBACK_DAYS,
} from '../constants/customer-tag-classifier.constant';
import { CustomerTagClassifierService } from '../services/customer-tag-classifier.service';

const DAY_MS = 86_400_000;

/**
 * Every 30 minutes, queues the conversations the classifier has not read since
 * the customer's latest message: a run skipped as stale, or one whose model
 * call failed. After a deploy it also catches up on the backlog, so nobody
 * has to run a command.
 */
@Injectable()
export class CustomerClassifierSweepScheduler {
    private readonly logger = new Logger(CustomerClassifierSweepScheduler.name);

    constructor(
        private readonly conversationRepository: ConversationRepository,
        private readonly classifierService: CustomerTagClassifierService,
        // Read by @ContextualCron for the per-run EntityManager fork.
        private readonly orm: MikroORM
    ) {}

    @ContextualCron(CronExpression.EVERY_30_MINUTES)
    async sweep(): Promise<void> {
        const now = Date.now();
        const ids = await this.conversationRepository.findUnclassifiedIds(
            new Date(now - CUSTOMER_TAG_CLASSIFIER_DEBOUNCE_MS),
            new Date(
                now - CUSTOMER_TAG_CLASSIFIER_SWEEP_LOOKBACK_DAYS * DAY_MS
            ),
            CUSTOMER_TAG_CLASSIFIER_SWEEP_LIMIT
        );
        let queued = 0;
        for (const id of ids) {
            try {
                await this.classifierService.scheduleNow(id);
                queued++;
            } catch (error: unknown) {
                this.logger.warn(
                    `classifier sweep: queue failed conv=${id}: ${(error as Error).message}`
                );
            }
        }
        if (ids.length) {
            this.logger.log(`classifier sweep: queued ${queued}/${ids.length}`);
        }
    }
}
