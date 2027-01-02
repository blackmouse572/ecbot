export enum ENUM_QUEUE_DRIVER {
    CLOUD_TASKS = 'cloud-tasks',
    INLINE = 'inline',
}

/** Every driver delivers a job as a POST to this path plus the queue name. */
export const QUEUE_TASK_PATH = '/api/v1/system/tasks';
