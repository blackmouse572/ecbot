import { ConfigService } from '@nestjs/config';
import { QUEUE_TASK_PATH } from './constants/queue.constant';
import { IQueueTaskRequest } from './interfaces/queue.interface';

/**
 * The HTTP request that delivers a job. Unless `origin` is given,
 * `CLOUD_TASKS_TARGET_URL` wins over the public `API_BACKEND_URL` (Docker
 * Compose points it at the internal network). The key is the one
 * `@ApiKeyCloudTasksProtected` accepts.
 */
export function buildQueueTaskRequest(
    configService: ConfigService,
    queue: string,
    jobName: string,
    payload: Record<string, any>,
    origin?: string
): IQueueTaskRequest {
    const targetUrl =
        origin ||
        configService.get<string>('cloudTasks.targetUrl') ||
        configService.get<string>('app.backendUrl');

    return {
        url: `${targetUrl}${QUEUE_TASK_PATH}/${queue}`,
        headers: {
            'content-type': 'application/json',
            'x-api-key': configService.get<string>('cloudTasks.systemApiKey'),
        },
        body: JSON.stringify({ jobName, ...payload }),
    };
}
