import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { NotificationModule } from '@app/modules/notification/notification.module';
import { WorkspaceRepositoryModule } from '@app/modules/workspace/repository/workspace.repository.module';
import { CloudTasksQueueModule } from '@app/worker/cloud-tasks-queue.module';
import { INTEGRATION_TELEGRAM_TIMEOUT_MS } from './constants/integration.constant';
import { TelegramIntegrationProvider } from './providers/telegram.integration-provider';
import { WebhookIntegrationProvider } from './providers/webhook.integration-provider';
import { IntegrationRepositoryModule } from './repository/integration.repository.module';
import { IntegrationDeliveryService } from './services/integration-delivery.service';
import { IntegrationDispatchService } from './services/integration-dispatch.service';
import { IntegrationEventService } from './services/integration-event.service';
import { IntegrationProviderRegistry } from './services/integration-provider.registry';
import { TelegramBotApiService } from './services/telegram-bot-api.service';

// Depends only on repositories and shared services, so any feature module
// can import it without a cycle.
@Module({
    imports: [
        IntegrationRepositoryModule,
        WorkspaceRepositoryModule,
        NotificationModule,
        CloudTasksQueueModule,
        HttpModule.register({ timeout: INTEGRATION_TELEGRAM_TIMEOUT_MS }),
    ],
    providers: [
        WebhookIntegrationProvider,
        TelegramBotApiService,
        TelegramIntegrationProvider,
        IntegrationProviderRegistry,
        IntegrationEventService,
        IntegrationDispatchService,
        IntegrationDeliveryService,
    ],
    exports: [
        IntegrationRepositoryModule,
        IntegrationProviderRegistry,
        IntegrationEventService,
        IntegrationDispatchService,
        IntegrationDeliveryService,
    ],
})
export class IntegrationModule {}
