import { ContextualCron } from '@app/common/database/decorators/contextual-cron.decorator';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { AgentLearnService } from '../services/agent-learn.service';

/** Daily at 03:00: deletes learn runs past their 7 days, drafts and all. */
@Injectable()
export class AgentLearnPruneScheduler {
    private readonly logger = new Logger(AgentLearnPruneScheduler.name);

    constructor(
        // @ContextualCron forks this per run.
        private readonly em: EntityManager,
        private readonly agentLearnService: AgentLearnService
    ) {}

    @ContextualCron(CronExpression.EVERY_DAY_AT_3AM)
    async prune(): Promise<void> {
        const deleted = await this.agentLearnService.deleteExpired();
        if (deleted) this.logger.log(`Deleted ${deleted} old learn runs`);
    }
}
