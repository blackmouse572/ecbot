import { HelperEgressService } from '@app/common/helper/services/helper.egress.service';
import { HelperEncryptionService } from '@app/common/helper/services/helper.encryption.service';
import { MessageService } from '@app/common/message/services/message.service';
import { PaginationService } from '@app/common/pagination/services/pagination.service';
import { QueueClient } from '@app/common/queue/queue.client';
import { IntegrationTaskController } from '@app/modules/integration/controllers/integration.task.controller';
import { IntegrationModule } from '@app/modules/integration/integration.module';
import { IntegrationDeliveryService } from '@app/modules/integration/services/integration-delivery.service';
import { IntegrationDispatchService } from '@app/modules/integration/services/integration-dispatch.service';
import { IntegrationEventService } from '@app/modules/integration/services/integration-event.service';
import { EntityManager, MikroORM } from '@mikro-orm/core';
import { EntityManager as SqlEntityManager } from '@mikro-orm/postgresql';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';

const em = { getRepository: jest.fn(() => ({})) };

const shared = [
    { provide: EntityManager, useValue: em },
    { provide: SqlEntityManager, useValue: em },
    { provide: MikroORM, useValue: { em } },
    { provide: ConfigService, useValue: { get: () => undefined } },
    { provide: HelperEgressService, useValue: {} },
    { provide: HelperEncryptionService, useValue: {} },
    { provide: MessageService, useValue: {} },
    { provide: PaginationService, useValue: {} },
    { provide: QueueClient, useValue: {} },
];

/** What CommonModule makes global in the app. */
@Global()
@Module({
    providers: shared,
    exports: shared.map(({ provide }) => provide),
})
class AppGlobalsModule {}

describe('IntegrationModule', () => {
    it('resolves with only the app-wide services around it', async () => {
        const moduleRef = await Test.createTestingModule({
            imports: [AppGlobalsModule, IntegrationModule],
            controllers: [IntegrationTaskController],
        }).compile();

        for (const service of [
            IntegrationEventService,
            IntegrationDispatchService,
            IntegrationDeliveryService,
            IntegrationTaskController,
        ]) {
            expect(moduleRef.get(service, { strict: false })).toBeInstanceOf(
                service
            );
        }
    });
});
