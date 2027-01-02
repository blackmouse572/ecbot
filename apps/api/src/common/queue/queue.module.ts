import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModuleRef } from '@nestjs/core';
import { ENUM_QUEUE_DRIVER } from './constants/queue.constant';
import { CloudTasksQueueDriver } from './drivers/cloud-tasks.queue-driver';
import { InlineQueueDriver } from './drivers/inline.queue-driver';
import { QueueClient } from './queue.client';

const DRIVERS = {
    [ENUM_QUEUE_DRIVER.CLOUD_TASKS]: CloudTasksQueueDriver,
    [ENUM_QUEUE_DRIVER.INLINE]: InlineQueueDriver,
};

// No CLOUD_TASKS_CLIENT provider on purpose: the Cloud Tasks driver builds the
// @google-cloud/tasks client on first use so the gRPC stack stays off the boot
// path. Tests still bind the token to inject a mock.
@Global()
@Module({
    providers: [
        CloudTasksQueueDriver,
        InlineQueueDriver,
        {
            provide: QueueClient,
            inject: [ConfigService, ModuleRef],
            useFactory: (config: ConfigService, moduleRef: ModuleRef) => {
                const name = config.get<string>('queue.driver');
                const driver = DRIVERS[name as ENUM_QUEUE_DRIVER];
                if (!driver) {
                    throw new Error(
                        `Unknown QUEUE_DRIVER "${name}"; use one of: ${Object.keys(DRIVERS).join(', ')}`
                    );
                }
                return moduleRef.get(driver);
            },
        },
    ],
    exports: [QueueClient],
})
export class QueueModule {}
