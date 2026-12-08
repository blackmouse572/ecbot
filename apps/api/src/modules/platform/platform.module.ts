import { AccountModule } from '@app/modules/account/account.module';
import { AccountRepositoryModule } from '@app/modules/account/repository/account.repository.module';
import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CloudTasksQueueModule } from '@app/worker/cloud-tasks-queue.module';
import { ChatbotModule } from '@app/modules/chatbot/chatbot.module';
import { ChatbotRepositoryModule } from '@app/modules/chatbot/repository/chatbot.repository.module';
import { ConversationModule } from '@app/modules/conversation/conversation.module';
import { ToolModule } from '@app/modules/tool/tool.module';
import { CustomerModule } from '@app/modules/customer/customer.module';
import { ApiChannelPlatformAdapter } from './adapters/api-channel/api-channel.platform-adapter';
import { InstagramPlatformAdapter } from './adapters/instagram/instagram.platform-adapter';
import { MessengerPlatformAdapter } from './adapters/messenger/messenger.platform-adapter';
import { ShopeePlatformAdapter } from './adapters/shopee/shopee.platform-adapter';
import { TelegramPlatformAdapter } from './adapters/telegram/telegram.platform-adapter';
import { ThreadsPlatformAdapter } from './adapters/threads/threads.platform-adapter';
import { TiktokPlatformAdapter } from './adapters/tiktok/tiktok.platform-adapter';
import { WebsitePlatformAdapter } from './adapters/website/website.platform-adapter';
import { WhatsAppPlatformAdapter } from './adapters/whatsapp/whatsapp.platform-adapter';
import { ZaloPlatformAdapter } from './adapters/zalo/zalo.platform-adapter';
import { PLATFORM_ADAPTER } from './interfaces/platform-adapter.interface';
import { PlatformAdapterRegistry } from './services/platform-adapter.registry';
import { MessageProcessorService } from './services/message-processor.service';
import { MessageDebounceService } from './services/message-debounce.service';
import { GenerationLeaseService } from './services/generation-lease.service';
import { InboundEventDedupeService } from './services/inbound-event-dedupe.service';
import { StreamingDelivery } from './services/streaming-delivery.service';
import { ReplyGenerationService } from './services/reply-generation.service';
import { TurnContextService } from './services/turn-context.service';
import { ConversationMemoryService } from './services/conversation-memory.service';
import { ConversationMemoryTaskService } from './services/conversation-memory-task.service';
import { InboundInboxService } from './services/inbound-inbox.service';
import { ActionRouter } from './services/action-router.service';
import { InboundReconciliationScheduler } from './schedulers/inbound-reconciliation.scheduler';
import { ReplyMissedAlertService } from './services/reply-missed-alert.service';
import { FollowupService } from './services/followup.service';
import { AbandonedIntentFollowupService } from './services/abandoned-intent-followup.service';
import { PlatformRepositoryModule } from './repository/platform.repository.module';
import { ApiChannelCallbackService } from './services/api-channel-callback.service';
import { ChannelRateLimitService } from './services/channel-rate-limit.service';
import { InboundDropReporterService } from './services/inbound-drop-reporter.service';
import { WidgetChatService } from './services/widget-chat.service';
import { WidgetSessionService } from './services/widget-session.service';
import { TurnstileModule } from '@app/common/turnstile/turnstile.module';
import { ConversationRepositoryModule } from '@app/modules/conversation/repository/conversation.repository.module';
import { AgentBuilderModule } from '@app/modules/agent-builder/agent-builder.module';
import { NotificationModule } from '@app/modules/notification/notification.module';
import { WorkspaceRepositoryModule } from '@app/modules/workspace/repository/workspace.repository.module';
import { ChannelAlertService } from './services/channel-alert.service';
import { ChannelDeliveryService } from './services/channel-delivery.service';
import { HandoffIntentService } from './services/handoff-intent.service';
import { HistoryImportService } from './services/history-import.service';

const ADAPTERS = [
    MessengerPlatformAdapter,
    ZaloPlatformAdapter,
    InstagramPlatformAdapter,
    TiktokPlatformAdapter,
    ShopeePlatformAdapter,
    TelegramPlatformAdapter,
    WhatsAppPlatformAdapter,
    ThreadsPlatformAdapter,
    ApiChannelPlatformAdapter,
    WebsitePlatformAdapter,
];

@Module({
    imports: [
        ConfigModule,
        HttpModule.register({ timeout: 1000 * 30 }),
        CloudTasksQueueModule,
        PlatformRepositoryModule,
        AccountModule,
        AccountRepositoryModule,
        ChatbotModule,
        ChatbotRepositoryModule,
        ToolModule,
        ConversationModule,
        CustomerModule,
        TurnstileModule,
        ConversationRepositoryModule,
        AgentBuilderModule,
        NotificationModule,
        WorkspaceRepositoryModule,
    ],
    providers: [
        ...ADAPTERS,
        {
            provide: PLATFORM_ADAPTER,
            useFactory: (...adapters) => adapters,
            inject: ADAPTERS,
        },
        PlatformAdapterRegistry,
        InboundInboxService,
        ApiChannelCallbackService,
        ChannelRateLimitService,
        InboundDropReporterService,
        ChannelAlertService,
        ChannelDeliveryService,
        WidgetSessionService,
        WidgetChatService,
        InboundReconciliationScheduler,
        ReplyMissedAlertService,
        GenerationLeaseService,
        InboundEventDedupeService,
        StreamingDelivery,
        ReplyGenerationService,
        HandoffIntentService,
        TurnContextService,
        ConversationMemoryService,
        ConversationMemoryTaskService,
        MessageDebounceService,
        MessageProcessorService,
        ActionRouter,
        FollowupService,
        AbandonedIntentFollowupService,
        HistoryImportService,
    ],
    exports: [
        PlatformAdapterRegistry,
        InboundInboxService,
        ChannelRateLimitService,
        InboundDropReporterService,
        WidgetSessionService,
        WidgetChatService,
        MessageProcessorService,
        ActionRouter,
        FollowupService,
        ReplyGenerationService,
        ReplyMissedAlertService,
        ConversationMemoryTaskService,
        HistoryImportService,
    ],
})
export class PlatformModule {}
