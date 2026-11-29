import { ContextualCron } from '@app/common/database/decorators/contextual-cron.decorator';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { MarketingJourneyService } from '../services/marketing-journey.service';

/**
 * Every hour (crons fire only at :00, see cron-cadence.spec.ts): runs the
 * steps that are due (#506), so a wait ends up to an hour late.
 */
@Injectable()
export class MarketingJourneyScheduler {
    constructor(
        // @ContextualCron forks this per run.
        private readonly em: EntityManager,
        private readonly journeyService: MarketingJourneyService
    ) {}

    @ContextualCron(CronExpression.EVERY_HOUR)
    run(): Promise<void> {
        return this.journeyService.runDue();
    }
}
