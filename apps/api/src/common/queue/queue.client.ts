import {
    IQueueEnqueueOptions,
    IQueuePendingJob,
} from './interfaces/queue.interface';

/**
 * The one way the API queues background work. `QueueModule` binds it to the
 * driver `QUEUE_DRIVER` names. Whatever the driver, a job arrives as a POST
 * to `/api/v1/system/tasks/<queue>` with the system key: 2xx means done,
 * anything else means retry (where the driver retries).
 */
export abstract class QueueClient {
    /**
     * False when there is no durable queue behind the client. Callers that
     * must not lose work (the inbound inbox) then run it themselves.
     */
    abstract isConfigured(): boolean;

    abstract enqueue(
        queue: string,
        jobName: string,
        // Job payloads are plain JSON of any shape, DTO instances included.
        payload: Record<string, any>,
        options?: IQueueEnqueueOptions
    ): Promise<void>;

    /** Drops a waiting job. A job that is already gone is not an error. */
    abstract cancel(queue: string, dedupeId: string): Promise<void>;

    /** Jobs that have not run yet, for callers that reconcile them. */
    abstract listPending(queue: string): Promise<IQueuePendingJob[]>;
}
