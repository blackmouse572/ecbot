import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CloudTasksClient } from '@google-cloud/tasks';
import {
    IQueueEnqueueOptions,
    IQueuePendingJob,
} from '../interfaces/queue.interface';
import { QueueClient } from '../queue.client';
import { buildQueueTaskRequest } from '../queue-task-request';

/**
 * Optional override for the underlying client — tests provide a mock here.
 * Left unbound in the app so the real client is built lazily; see `getClient`.
 */
export const CLOUD_TASKS_CLIENT = 'CLOUD_TASKS_CLIENT';

/** gRPC status code for ALREADY_EXISTS, exposed as `.code` on google-gax errors. */
const GRPC_STATUS_ALREADY_EXISTS = 6;
/** gRPC status code for NOT_FOUND, which is a successful delete outcome. */
const GRPC_STATUS_NOT_FOUND = 5;

const MAX_ATTEMPTS = 3;
/** Backoff between attempts, in ms — short since some callers are in an HTTP request path. */
const RETRY_BACKOFF_MS = [100, 400];

@Injectable()
export class CloudTasksQueueDriver extends QueueClient {
    private clientPromise?: Promise<CloudTasksClient>;

    constructor(
        private readonly configService: ConfigService,
        @Optional()
        @Inject(CLOUD_TASKS_CLIENT)
        private readonly injectedClient?: CloudTasksClient
    ) {
        super();
    }

    /**
     * @google-cloud/tasks drags in google-gax + grpc-js + protobufjs (~4MB of
     * JS) — far too much to pay for on every boot when most instances never
     * enqueue. Build it on first use instead.
     */
    private getClient(): Promise<CloudTasksClient> {
        if (this.injectedClient) return Promise.resolve(this.injectedClient);

        // Don't cache a rejection — a failed first attempt would otherwise
        // poison every later enqueue until the process restarts.
        return (this.clientPromise ??= this.createClient().catch(err => {
            this.clientPromise = undefined;
            throw err;
        }));
    }

    private async createClient(): Promise<CloudTasksClient> {
        const client = await this.buildClient();

        // Start it here, where a failure (e.g. no credentials) is a plain
        // rejection. Each generated method also runs
        // `this.initialize().catch(err => { throw err; })`, so calling one
        // on a client that failed to start leaves an unhandled rejection
        // that exits the process.
        await client.initialize();
        return client;
    }

    private async buildClient(): Promise<CloudTasksClient> {
        const { CloudTasksClient } = await import('@google-cloud/tasks');
        const emulatorHost = this.configService.get<string>(
            'cloudTasks.emulatorHost'
        );

        if (!emulatorHost) return new CloudTasksClient();

        const { credentials } = await import('@grpc/grpc-js');
        const [servicePath, port] = emulatorHost.split(':');

        return new CloudTasksClient({
            servicePath,
            port: port ? Number(port) : 443,
            sslCreds: credentials.createInsecure(),
        });
    }

    /**
     * False when neither a GCP project nor an emulator is set: there is
     * nowhere to create tasks, so callers that can degrade (the inbound
     * inbox) run the work inline instead of failing.
     */
    isConfigured(): boolean {
        return Boolean(
            this.configService.get<string>('cloudTasks.projectId') ||
            this.configService.get<string>('cloudTasks.emulatorHost')
        );
    }

    async enqueue(
        queue: string,
        jobName: string,
        payload: Record<string, any>,
        options: IQueueEnqueueOptions = {}
    ): Promise<void> {
        const { url, headers, body } = buildQueueTaskRequest(
            this.configService,
            queue,
            jobName,
            payload
        );

        const client = await this.getClient();
        const request = {
            parent: client.queuePath(this.projectId, this.location, queue),
            task: {
                name: options.dedupeId
                    ? client.taskPath(
                          this.projectId,
                          this.location,
                          queue,
                          options.dedupeId
                      )
                    : undefined,
                httpRequest: {
                    httpMethod: 'POST' as const,
                    url,
                    headers,
                    body: Buffer.from(body).toString('base64'),
                },
                scheduleTime: options.runAt
                    ? { seconds: Math.floor(options.runAt.getTime() / 1000) }
                    : undefined,
            },
        };

        let lastError: unknown;

        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                await client.createTask(request);
                return;
            } catch (err: unknown) {
                if (
                    (err as { code?: number })?.code ===
                    GRPC_STATUS_ALREADY_EXISTS
                ) {
                    // A prior attempt already created this exact task name — goal achieved.
                    return;
                }

                lastError = err;
                if (attempt < MAX_ATTEMPTS) {
                    await this.delay(RETRY_BACKOFF_MS[attempt - 1]);
                }
            }
        }

        throw lastError;
    }

    async cancel(queue: string, dedupeId: string): Promise<void> {
        const client = await this.getClient();

        try {
            await client.deleteTask({
                name: client.taskPath(
                    this.projectId,
                    this.location,
                    queue,
                    dedupeId
                ),
            });
        } catch (err: unknown) {
            if ((err as { code?: number })?.code === GRPC_STATUS_NOT_FOUND)
                return;
            throw err;
        }
    }

    async listPending(queue: string): Promise<IQueuePendingJob[]> {
        const client = await this.getClient();
        const records: IQueuePendingJob[] = [];
        for await (const task of client.listTasksAsync({
            parent: client.queuePath(this.projectId, this.location, queue),
            responseView: 'FULL',
        })) {
            const body = task.httpRequest?.body;
            if (!body || !task.name) continue;

            let payload: Record<string, unknown>;
            try {
                payload = JSON.parse(
                    Buffer.from(body as string, 'base64').toString('utf8')
                ) as Record<string, unknown>;
            } catch {
                continue;
            }
            const scheduleSeconds = task.scheduleTime?.seconds;
            records.push({
                dedupeId: task.name.split('/').pop() as string,
                runAt:
                    scheduleSeconds === undefined
                        ? undefined
                        : new Date(Number(scheduleSeconds) * 1000),
                payload,
            });
        }

        return records;
    }

    private get projectId(): string {
        return this.configService.get<string>('cloudTasks.projectId')!;
    }

    private get location(): string {
        return this.configService.get<string>('cloudTasks.location')!;
    }

    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}
