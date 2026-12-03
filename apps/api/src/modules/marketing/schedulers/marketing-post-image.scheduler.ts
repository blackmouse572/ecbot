import { ContextualCron } from '@app/common/database/decorators/contextual-cron.decorator';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { MarketingPostImageService } from '../services/marketing-post-image.service';

/** Hourly: removes Soạn bài photos that no post has used for 7 days. */
@Injectable()
export class MarketingPostImageScheduler {
    private readonly logger = new Logger(MarketingPostImageScheduler.name);

    constructor(
        // @ContextualCron forks this per run.
        private readonly em: EntityManager,
        private readonly imageService: MarketingPostImageService
    ) {}

    @ContextualCron(CronExpression.EVERY_HOUR)
    async run(): Promise<void> {
        try {
            await this.imageService.sweep(new Date());
        } catch (err) {
            this.logger.error(
                `Post photo sweep failed: ${(err as Error)?.message}`
            );
        }
    }
}
