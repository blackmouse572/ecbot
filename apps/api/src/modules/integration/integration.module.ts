import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { INTEGRATION_TELEGRAM_TIMEOUT_MS } from './constants/integration.constant';
import { TelegramIntegrationProvider } from './providers/telegram.integration-provider';
import { WebhookIntegrationProvider } from './providers/webhook.integration-provider';
import { IntegrationRepositoryModule } from './repository/integration.repository.module';
import { IntegrationProviderRegistry } from './services/integration-provider.registry';
import { TelegramBotApiService } from './services/telegram-bot-api.service';

// Depends only on repositories and shared services, so any feature module
// can import it without a cycle.
@Module({
    imports: [
        IntegrationRepositoryModule,
        HttpModule.register({ timeout: INTEGRATION_TELEGRAM_TIMEOUT_MS }),
    ],
    providers: [
        WebhookIntegrationProvider,
        TelegramBotApiService,
        TelegramIntegrationProvider,
        IntegrationProviderRegistry,
    ],
    exports: [IntegrationRepositoryModule, IntegrationProviderRegistry],
})
export class IntegrationModule {}
