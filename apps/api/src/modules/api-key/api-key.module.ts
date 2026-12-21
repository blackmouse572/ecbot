import { Module } from '@nestjs/common';
import { ApiKeyRepositoryModule } from 'src/modules/api-key/repository/api-key.repository.module';
import { ApiKeyCacheService } from 'src/modules/api-key/services/api-key-cache.service';
import { ApiKeyService } from 'src/modules/api-key/services/api-key.service';

@Module({
    providers: [ApiKeyService, ApiKeyCacheService],
    exports: [ApiKeyService, ApiKeyCacheService],
    controllers: [],
    imports: [ApiKeyRepositoryModule],
})
export class ApiKeyModule {}
