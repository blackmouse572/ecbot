import { ContextualCron } from '@app/common/database/decorators/contextual-cron.decorator';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { MarketingPostSuggestService } from '../services/marketing-post-suggest.service';

/**
 * Hourly: on Monday's suggestion hour in shop time, queues each workspace's
 * Gợi ý for the week (the service checks the hour; the task name keeps it to
 * once a week).
 */
@Injectable()
export class MarketingPostSuggestScheduler {
    constructor(
        // @ContextualCron forks this per run.
        private readonly em: EntityManager,
        private readonly suggestService: MarketingPostSuggestService
    ) {}

    @ContextualCron(CronExpression.EVERY_HOUR)
    run(): Promise<void> {
        return this.suggestService.enqueueWeekly();
    }
}
