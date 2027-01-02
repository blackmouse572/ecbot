export interface IQueueEnqueueOptions {
    /**
     * A second job with the same id is dropped. Cloud Tasks keeps the id
     * for about 1 hour after the job ran; the inline driver only while it waits.
     * Cloud Tasks allows only `[A-Za-z0-9_-]`, so hash external ids.
     */
    dedupeId?: string;
    /** Run no earlier than this. */
    runAt?: Date;
}

export interface IQueuePendingJob {
    dedupeId: string;
    runAt?: Date;
    /** The job body: `{ jobName, ...payload }`. */
    payload: Record<string, unknown>;
}

export interface IQueueTaskRequest {
    url: string;
    headers: Record<string, string>;
    /** JSON of `{ jobName, ...payload }`. */
    body: string;
}
