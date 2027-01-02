import { Injectable } from '@nestjs/common';
import { QueueClient } from 'src/common/queue/queue.client';

export interface CloudTasksEnqueueOptions {
    taskName?: string;
    scheduleTime?: Date;
}

export interface CloudTaskRecord {
    taskName: string;
    scheduleTime?: Date;
    payload: Record<string, unknown>;
}

/**
 * The old queue client, forwarding to the bound `QueueClient` driver. Kept
 * only until every caller injects `QueueClient` itself; new code must not
 * use it.
 */
@Injectable()
export class CloudTasksQueueClient {
    constructor(private readonly queue: QueueClient) {}

    isConfigured(): boolean {
        return this.queue.isConfigured();
    }

    enqueue(
        queue: string,
        jobName: string,
        payload: Record<string, any>,
        options: CloudTasksEnqueueOptions = {}
    ): Promise<void> {
        return this.queue.enqueue(queue, jobName, payload, {
            dedupeId: options.taskName,
            runAt: options.scheduleTime,
        });
    }

    deleteTask(queue: string, taskName: string): Promise<void> {
        return this.queue.cancel(queue, taskName);
    }

    async listTasks(queue: string): Promise<CloudTaskRecord[]> {
        const jobs = await this.queue.listPending(queue);
        return jobs.map(job => ({
            taskName: job.dedupeId,
            scheduleTime: job.runAt,
            payload: job.payload,
        }));
    }
}
