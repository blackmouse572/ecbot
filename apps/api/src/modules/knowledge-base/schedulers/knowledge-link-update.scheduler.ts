import { ContextualCron } from '@app/common/database/decorators/contextual-cron.decorator';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { KnowledgeLinkUpdateService } from '../services/knowledge-link-update.service';

/**
 * Daily at 02:00: queues the shared files that were last read a week ago, so
 * each one is updated weekly without the whole set landing on one night.
 */
@Injectable()
export class KnowledgeLinkUpdateScheduler {
    constructor(
        // @ContextualCron forks this per run.
        private readonly em: EntityManager,
        private readonly linkUpdateService: KnowledgeLinkUpdateService
    ) {}

    @ContextualCron(CronExpression.EVERY_DAY_AT_2AM)
    async run(): Promise<void> {
        await this.linkUpdateService.enqueueDue();
    }
}
