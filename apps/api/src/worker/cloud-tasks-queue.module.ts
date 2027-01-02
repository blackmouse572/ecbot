import { Module } from '@nestjs/common';
import { CloudTasksQueueClient } from './cloud-tasks-queue.client';

// Forwards to the global QueueModule's driver; see CloudTasksQueueClient.
@Module({
    providers: [CloudTasksQueueClient],
    exports: [CloudTasksQueueClient],
})
export class CloudTasksQueueModule {}
