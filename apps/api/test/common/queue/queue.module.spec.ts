import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { CloudTasksQueueDriver } from '../../../src/common/queue/drivers/cloud-tasks.queue-driver';
import { InlineQueueDriver } from '../../../src/common/queue/drivers/inline.queue-driver';
import { QueueClient } from '../../../src/common/queue/queue.client';
import { QueueModule } from '../../../src/common/queue/queue.module';
import CloudTasksConfig from '../../../src/configs/cloud-tasks.config';
import QueueConfig from '../../../src/configs/queue.config';

describe('QueueModule', () => {
    const env = { ...process.env };

    afterEach(() => {
        process.env = { ...env };
    });

    async function resolve(vars: Record<string, string | undefined>) {
        for (const key of [
            'QUEUE_DRIVER',
            'CLOUD_TASKS_PROJECT_ID',
            'CLOUD_TASKS_EMULATOR_HOST',
        ]) {
            delete process.env[key];
        }
        Object.assign(process.env, vars);

        const module = await Test.createTestingModule({
            imports: [
                ConfigModule.forRoot({
                    load: [QueueConfig, CloudTasksConfig],
                    ignoreEnvFile: true,
                    isGlobal: true,
                }),
                QueueModule,
            ],
        }).compile();

        return module.get(QueueClient);
    }

    it('uses Cloud Tasks when a GCP project is set', async () => {
        await expect(
            resolve({ CLOUD_TASKS_PROJECT_ID: 'eccho-dev' })
        ).resolves.toBeInstanceOf(CloudTasksQueueDriver);
    });

    it('uses Cloud Tasks when only the emulator is set', async () => {
        await expect(
            resolve({ CLOUD_TASKS_EMULATOR_HOST: 'localhost:8123' })
        ).resolves.toBeInstanceOf(CloudTasksQueueDriver);
    });

    it('runs jobs inline when no queue is set up', async () => {
        await expect(resolve({})).resolves.toBeInstanceOf(InlineQueueDriver);
    });

    it('follows QUEUE_DRIVER over the Cloud Tasks settings', async () => {
        await expect(
            resolve({
                QUEUE_DRIVER: 'inline',
                CLOUD_TASKS_PROJECT_ID: 'eccho-dev',
            })
        ).resolves.toBeInstanceOf(InlineQueueDriver);
    });

    it.each(['sqs', 'constructor', 'toString'])(
        'refuses an unknown QUEUE_DRIVER "%s" at boot',
        async name => {
            await expect(resolve({ QUEUE_DRIVER: name })).rejects.toThrow(
                /Unknown QUEUE_DRIVER/
            );
        }
    );
});
