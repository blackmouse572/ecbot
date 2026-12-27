import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AiProviderEntity } from './entities/ai-provider.entity';
import { AiProviderRepository } from './repositories/ai-provider.repository';

@Module({
    providers: [AiProviderRepository],
    exports: [AiProviderRepository],
    controllers: [],
    imports: [MikroOrmModule.forFeature([AiProviderEntity])],
})
export class AiProviderRepositoryModule {}
