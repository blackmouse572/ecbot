import { Module } from '@nestjs/common';
import { WebhookIntegrationProvider } from './providers/webhook.integration-provider';
import { IntegrationRepositoryModule } from './repository/integration.repository.module';
import { IntegrationProviderRegistry } from './services/integration-provider.registry';

// Depends only on repositories and shared services, so any feature module
// can import it without a cycle.
@Module({
    imports: [IntegrationRepositoryModule],
    providers: [WebhookIntegrationProvider, IntegrationProviderRegistry],
    exports: [IntegrationRepositoryModule, IntegrationProviderRegistry],
})
export class IntegrationModule {}
