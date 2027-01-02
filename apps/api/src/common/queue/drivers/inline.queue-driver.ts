import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    IQueueEnqueueOptions,
    IQueuePendingJob,
} from '../interfaces/queue.interface';
import { QueueClient } from '../queue.client';
import { buildQueueTaskRequest } from '../queue-task-request';

/** setTimeout fires at once past 2^31-1 ms (~24.8 days), so waits are chained. */
const MAX_TIMER_MS = 2 ** 31 - 1;
/**
 * Callers often enqueue before their transaction commits. A queue's network
 * hop hides that; here a short wait does, so the job usually reads committed
 * rows. Not a guarantee.
 */
const MIN_DELAY_MS = 1000;

interface IInlineJob extends IQueuePendingJob {
    queue: string;
    timer?: NodeJS.Timeout;
}

/**
 * No queue: each job is POSTed to this process's own task route on loopback,
 * at least 1 s after it was enqueued, once, with no retry. Waiting jobs live
 * in memory and are lost on restart, so this is for development, not
 * production. The task routes still check `CLOUD_TASKS_SYSTEM_API_KEY`, so
 * enqueue throws without it rather than queue a job that can only fail.
 */
@Injectable()
export class InlineQueueDriver extends QueueClient {
    private readonly logger = new Logger(InlineQueueDriver.name);
    private readonly jobs = new Map<string, IInlineJob>();

    constructor(private readonly configService: ConfigService) {
        super();
    }

    isConfigured(): boolean {
        return false;
    }

    async enqueue(
        queue: string,
        jobName: string,
        payload: Record<string, any>,
        options: IQueueEnqueueOptions = {}
    ): Promise<void> {
        if (!this.configService.get<string>('cloudTasks.systemApiKey')) {
            throw new Error(
                'QUEUE_DRIVER=inline needs CLOUD_TASKS_SYSTEM_API_KEY (a seeded SYSTEM key) to call the task routes'
            );
        }

        const dedupeId = options.dedupeId ?? randomUUID();
        const key = this.key(queue, dedupeId);
        if (this.jobs.has(key)) return;

        const job: IInlineJob = {
            queue,
            dedupeId,
            runAt: options.runAt,
            payload: { jobName, ...payload },
        };
        this.jobs.set(key, job);
        this.schedule(key, job);
    }

    async cancel(queue: string, dedupeId: string): Promise<void> {
        const key = this.key(queue, dedupeId);
        clearTimeout(this.jobs.get(key)?.timer);
        this.jobs.delete(key);
    }

    async listPending(queue: string): Promise<IQueuePendingJob[]> {
        return [...this.jobs.values()].flatMap(job =>
            job.queue === queue
                ? [
                      {
                          dedupeId: job.dedupeId,
                          runAt: job.runAt,
                          payload: job.payload,
                      },
                  ]
                : []
        );
    }

    private schedule(key: string, job: IInlineJob): void {
        const wait = Math.max(
            MIN_DELAY_MS,
            (job.runAt?.getTime() ?? 0) - Date.now()
        );
        job.timer = setTimeout(
            () => {
                if (wait > MAX_TIMER_MS) return this.schedule(key, job);
                this.jobs.delete(key);
                void this.run(job);
            },
            Math.min(wait, MAX_TIMER_MS)
        );
        job.timer.unref?.();
    }

    private async run(job: IInlineJob): Promise<void> {
        const { jobName, ...payload } = job.payload;
        const { url, headers, body } = buildQueueTaskRequest(
            this.configService,
            job.queue,
            jobName as string,
            payload,
            `http://127.0.0.1:${this.configService.get<number>('app.http.port')}`
        );

        try {
            const res = await fetch(url, { method: 'POST', headers, body });
            if (!res.ok) {
                this.logger.warn(
                    `Inline job ${job.queue}/${String(jobName)} failed with ${res.status}`
                );
            }
        } catch (err: unknown) {
            this.logger.warn(
                `Inline job ${job.queue}/${String(jobName)} failed: ${(err as Error)?.message}`
            );
        }
    }

    private key(queue: string, dedupeId: string): string {
        return `${queue}:${dedupeId}`;
    }
}
