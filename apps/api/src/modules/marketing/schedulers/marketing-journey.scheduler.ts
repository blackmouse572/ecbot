import { ContextualCron } from '@app/common/database/decorators/contextual-cron.decorator';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { MarketingJourneyService } from '../services/marketing-journey.service';

/**
 * Every 30 minutes (crons fire only at :00 and :30, see
 * cron-cadence.spec.ts): runs the steps that are due (#506), so a wait ends
 * up to half an hour late.
 */
@Injectable()
export class MarketingJourneyScheduler {
    constructor(
        // @ContextualCron forks this per run.
        private readonly em: EntityManager,
        private readonly journeyService: MarketingJourneyService
    ) {}

    @ContextualCron(CronExpression.EVERY_30_MINUTES)
    run(): Promise<void> {
        return this.journeyService.runDue();
    }
}
