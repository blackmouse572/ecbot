import { Module } from '@nestjs/common';
import { IntegrationRepositoryModule } from './repository/integration.repository.module';

// Depends only on repositories and shared services, so any feature module
// can import it without a cycle.
@Module({
    imports: [IntegrationRepositoryModule],
    exports: [IntegrationRepositoryModule],
})
export class IntegrationModule {}
