import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { IntegrationChatLinkEntity } from './entities/integration-chat-link.entity';
import { IntegrationEntity } from './entities/integration.entity';
import { IntegrationChatLinkRepository } from './repositories/integration-chat-link.repository';
import { IntegrationRepository } from './repositories/integration.repository';

@Module({
    imports: [
        MikroOrmModule.forFeature([
            IntegrationEntity,
            IntegrationChatLinkEntity,
        ]),
    ],
    providers: [IntegrationRepository, IntegrationChatLinkRepository],
    exports: [IntegrationRepository, IntegrationChatLinkRepository],
})
export class IntegrationRepositoryModule {}
