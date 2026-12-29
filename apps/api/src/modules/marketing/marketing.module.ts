import { ChatbotModule } from '@app/modules/chatbot/chatbot.module';
import { ChatbotRepositoryModule } from '@app/modules/chatbot/repository/chatbot.repository.module';
import { AgentBuilderModule } from '@app/modules/agent-builder/agent-builder.module';
import { CustomerEntity } from '@app/modules/customer/repository/entities/customer.entity';
import { ConversationRepositoryModule } from '@app/modules/conversation/repository/conversation.repository.module';
import { CloudTasksQueueModule } from '@app/worker/cloud-tasks-queue.module';
import { AccountModule } from '@app/modules/account/account.module';
import { HttpModule } from '@nestjs/axios';
import { AccountRepositoryModule } from '@app/modules/account/repository/account.repository.module';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AwsModule } from '@app/modules/aws/aws.module';
import { MarketingPostImageService } from './services/marketing-post-image.service';
import { MARKETING_POST_PUBLISHERS } from './constants/marketing-post.constant';
import { IMarketingPostPublisher } from './interfaces/marketing-post.interface';
import { MarketingPostFacebookPublisher } from './publishers/marketing-post-facebook.publisher';
import { MarketingPostInstagramPublisher } from './publishers/marketing-post-instagram.publisher';
import { MarketingPostTelegramPublisher } from './publishers/marketing-post-telegram.publisher';
import { MarketingPostThreadsPublisher } from './publishers/marketing-post-threads.publisher';
import { MarketingPostEntity } from './repository/entities/marketing-post.entity';
import { MarketingPostImageEntity } from './repository/entities/marketing-post-image.entity';
import { MarketingPostImageRepository } from './repository/repositories/marketing-post-image.repository';
import { MarketingPostImageScheduler } from './schedulers/marketing-post-image.scheduler';
import { MarketingPostTargetEntity } from './repository/entities/marketing-post-target.entity';
import { MarketingPostRepository } from './repository/repositories/marketing-post.repository';
import { MarketingPostTargetRepository } from './repository/repositories/marketing-post-target.repository';
import { MarketingPostService } from './services/marketing-post.service';
import { MarketingPostPublishService } from './services/marketing-post-publish.service';
import { MarketingPostVariantService } from './services/marketing-post-variant.service';
import { MarketingJourneyEntity } from './repository/entities/marketing-journey.entity';
import { MarketingMessageEntity } from './repository/entities/marketing-message.entity';
import { MarketingSendEntity } from './repository/entities/marketing-send.entity';
import { MarketingSavedAudienceEntity } from './repository/entities/marketing-saved-audience.entity';
import { MarketingSettingsEntity } from './repository/entities/marketing-settings.entity';
import { MarketingProfileEntity } from './repository/entities/marketing-profile.entity';
import { MarketingProfileRepository } from './repository/repositories/marketing-profile.repository';
import { MarketingProfileService } from './services/marketing-profile.service';
import { MarketingAudienceRepository } from './repository/repositories/marketing-audience.repository';
import { MarketingJourneyRepository } from './repository/repositories/marketing-journey.repository';
import { MarketingMessageRepository } from './repository/repositories/marketing-message.repository';
import { MarketingSendRepository } from './repository/repositories/marketing-send.repository';
import { MarketingOverviewRepository } from './repository/repositories/marketing-overview.repository';
import { MarketingSavedAudienceRepository } from './repository/repositories/marketing-saved-audience.repository';
import { MarketingSettingsRepository } from './repository/repositories/marketing-settings.repository';
import { MarketingAudienceService } from './services/marketing-audience.service';
import { MarketingOverviewService } from './services/marketing-overview.service';
import { MarketingProfileDraftService } from './services/marketing-profile-draft.service';
import { NotificationModule } from '@app/modules/notification/notification.module';
import { WorkspaceRepositoryModule } from '@app/modules/workspace/repository/workspace.repository.module';
import { MarketingPostNoticeService } from './services/marketing-post-notice.service';
import { MarketingSavedAudienceService } from './services/marketing-saved-audience.service';
import { MarketingDraftService } from './services/marketing-draft.service';
import { MarketingSendService } from './services/marketing-send.service';
import { MarketingSettingsService } from './services/marketing-settings.service';
import { MarketingAutoSendScheduler } from './schedulers/marketing-auto-send.scheduler';
import { MarketingPostSuggestScheduler } from './schedulers/marketing-post-suggest.scheduler';
import { MarketingPostSuggestService } from './services/marketing-post-suggest.service';
import { MarketingJourneyScheduler } from './schedulers/marketing-journey.scheduler';
import { MarketingJourneyService } from './services/marketing-journey.service';

/** Tiếp thị v2 (#502 onward): Tổng quan, audiences, the send rules and sends. */
@Module({
    imports: [
        MikroOrmModule.forFeature([
            CustomerEntity,
            MarketingSavedAudienceEntity,
            MarketingSettingsEntity,
            MarketingProfileEntity,
            MarketingMessageEntity,
            MarketingSendEntity,
            MarketingJourneyEntity,
            MarketingPostEntity,
            MarketingPostImageEntity,
            MarketingPostTargetEntity,
        ]),
        ConversationRepositoryModule,
        ChatbotRepositoryModule,
        ChatbotModule,
        CloudTasksQueueModule,
        AgentBuilderModule,
        AccountRepositoryModule,
        AccountModule,
        AwsModule,
        HttpModule.register({ timeout: 1000 * 30 }),
        NotificationModule,
        WorkspaceRepositoryModule,
    ],
    providers: [
        MarketingOverviewRepository,
        MarketingOverviewService,
        MarketingProfileDraftService,
        MarketingAudienceRepository,
        MarketingAudienceService,
        MarketingSavedAudienceRepository,
        MarketingSavedAudienceService,
        MarketingSettingsRepository,
        MarketingSettingsService,
        MarketingProfileRepository,
        MarketingProfileService,
        MarketingSendRepository,
        MarketingMessageRepository,
        MarketingSendService,
        MarketingDraftService,
        MarketingAutoSendScheduler,
        MarketingPostSuggestScheduler,
        MarketingPostSuggestService,
        MarketingJourneyRepository,
        MarketingJourneyService,
        MarketingJourneyScheduler,
        MarketingPostRepository,
        MarketingPostImageRepository,
        MarketingPostImageScheduler,
        MarketingPostTargetRepository,
        MarketingPostService,
        MarketingPostPublishService,
        MarketingPostNoticeService,
        MarketingPostVariantService,
        MarketingPostImageService,
        MarketingPostFacebookPublisher,
        MarketingPostInstagramPublisher,
        MarketingPostThreadsPublisher,
        MarketingPostTelegramPublisher,
        {
            provide: MARKETING_POST_PUBLISHERS,
            useFactory: (...publishers: IMarketingPostPublisher[]) =>
                publishers,
            inject: [
                MarketingPostFacebookPublisher,
                MarketingPostInstagramPublisher,
                MarketingPostThreadsPublisher,
                MarketingPostTelegramPublisher,
            ],
        },
    ],
    exports: [
        MarketingProfileDraftService,
        MarketingOverviewService,
        MarketingAudienceService,
        MarketingSavedAudienceService,
        MarketingSettingsService,
        MarketingProfileService,
        MarketingSendService,
        MarketingDraftService,
        MarketingPostService,
        MarketingPostPublishService,
        MarketingPostSuggestService,
        MarketingPostVariantService,
        MarketingPostImageService,
    ],
})
export class MarketingModule {}
