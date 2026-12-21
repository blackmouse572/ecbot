import { NotificationEntity } from '@app/modules/notification/repository/entities/notification.entity';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import { MikroORM, RequestContext } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { INTEGRATION_EVENT_QUEUE } from '../constants/integration.constant';
import { ENUM_INTEGRATION_PROCESS } from '../enums/integration.enum';
import { ENUM_WORKSPACE_EVENT } from '../enums/workspace-event.enum';
import { IWorkspaceEvent } from '../interfaces/workspace-event.interface';
import { IntegrationRepository } from '../repository/repositories/integration.repository';
import { IntegrationDispatchService } from './integration-dispatch.service';

/**
 * The one call a feature makes when something happened in a workspace. Call
 * it after the database write has committed. It never throws: an alert must
 * not break the work that raised it.
 */
@Injectable()
export class IntegrationEventService {
    private readonly logger = new Logger(IntegrationEventService.name);

    constructor(
        private readonly integrationRepository: IntegrationRepository,
        private readonly dispatchService: IntegrationDispatchService,
        private readonly cloudTasksClient: CloudTasksQueueClient,
        private readonly orm: MikroORM
    ) {}

    async emit(
        input: Omit<IWorkspaceEvent, 'id' | 'createdAt'>
    ): Promise<void> {
        try {
            if (
                !(await this.integrationRepository.existsActive(
                    input.workspaceId
                ))
            ) {
                return;
            }

            const event: IWorkspaceEvent = {
                ...input,
                id: `evt_${randomUUID()}`,
                createdAt: new Date().toISOString(),
            };

            if (!this.cloudTasksClient.isConfigured()) {
                this.fanOutInProcess(event);

                return;
            }

            await this.cloudTasksClient.enqueue(
                INTEGRATION_EVENT_QUEUE,
                ENUM_INTEGRATION_PROCESS.FAN_OUT,
                { event },
                { taskName: event.id }
            );
        } catch (err: unknown) {
            this.logger.warn(
                `${input.type} not sent to integrations workspace=${input.workspaceId}: ${String(err)}`
            );
        }
    }

    /** Emits with the text and link of the bell the same people just got. */
    async emitFromNotification(input: {
        type: ENUM_WORKSPACE_EVENT;
        workspaceId: string;
        recipientIds: string[];
        notification?: NotificationEntity;
        data: Record<string, string>;
    }): Promise<void> {
        const { notification, ...event } = input;

        if (!notification) return;

        await this.emit({
            ...event,
            title: notification.title,
            message: notification.message,
            actionUrl: notification.metadata?.actionUrl,
            actionText: notification.metadata?.actionText,
        });
    }

    /**
     * Not awaited: without Cloud Tasks the caller still must not wait for a
     * slow receiver. Its own EntityManager, as a task request would have.
     */
    private fanOutInProcess(event: IWorkspaceEvent): void {
        RequestContext.create(this.orm.em, () =>
            this.dispatchService.fanOut(event)
        ).catch((err: unknown) =>
            this.logger.warn(
                `${event.type} fan-out failed in-process event=${event.id}: ${String(err)}`
            )
        );
    }
}
