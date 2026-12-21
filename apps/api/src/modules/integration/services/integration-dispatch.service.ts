import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import { MikroORM, RequestContext } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { INTEGRATION_DELIVERY_QUEUE } from '../constants/integration.constant';
import { ENUM_INTEGRATION_PROCESS } from '../enums/integration.enum';
import { IDestination } from '../interfaces/integration-destination.interface';
import { IWorkspaceEvent } from '../interfaces/workspace-event.interface';
import { IntegrationChatLinkRepository } from '../repository/repositories/integration-chat-link.repository';
import { IntegrationRepository } from '../repository/repositories/integration.repository';
import { webhookSubscribes } from '../utils/webhook-subscribes.util';
import { IntegrationDeliveryService } from './integration-delivery.service';

/** Turns one event into one delivery per destination. */
@Injectable()
export class IntegrationDispatchService {
    private readonly logger = new Logger(IntegrationDispatchService.name);

    constructor(
        private readonly integrationRepository: IntegrationRepository,
        private readonly chatLinkRepository: IntegrationChatLinkRepository,
        private readonly deliveryService: IntegrationDeliveryService,
        private readonly cloudTasksClient: CloudTasksQueueClient,
        private readonly orm: MikroORM
    ) {}

    /**
     * Rejects when a delivery could not be queued, after trying them all. The
     * task then runs again, and the names of the deliveries already queued
     * keep them from going out twice.
     */
    async fanOut(event: IWorkspaceEvent): Promise<void> {
        const destinations = await this.destinations(event);

        if (!this.cloudTasksClient.isConfigured()) {
            await Promise.all(
                destinations.map(destination =>
                    this.deliverInProcess(event, destination)
                )
            );

            return;
        }

        const results = await Promise.allSettled(
            destinations.map(destination =>
                this.cloudTasksClient.enqueue(
                    INTEGRATION_DELIVERY_QUEUE,
                    ENUM_INTEGRATION_PROCESS.DELIVER,
                    { event, destination },
                    {
                        taskName: `${event.id}-${this.destinationId(destination)}`,
                    }
                )
            )
        );

        const failed = results.find(result => result.status === 'rejected');

        if (failed) throw failed.reason;
    }

    private async destinations(
        event: IWorkspaceEvent
    ): Promise<IDestination[]> {
        const integrations = await this.integrationRepository.findActive(
            event.workspaceId
        );

        const links = await this.chatLinkRepository.findActiveByIntegrations(
            integrations.map(({ id }) => id)
        );

        const isPlatformEvent = event.workspaceId === null;

        return [
            ...integrations
                .filter(integration =>
                    webhookSubscribes(integration, event.type)
                )
                .map(({ id }): IDestination => ({
                    kind: 'WEBHOOK',
                    integrationId: id,
                })),
            ...links
                .filter(
                    link =>
                        !link.mutedEvents.includes(event.type) &&
                        (isPlatformEvent ||
                            event.recipientIds.includes(link.user.id))
                )
                .map(({ id }): IDestination => ({ kind: 'CHAT', linkId: id })),
        ];
    }

    /** Never rejects, so one destination cannot stop the others. */
    private async deliverInProcess(
        event: IWorkspaceEvent,
        destination: IDestination
    ): Promise<void> {
        try {
            await RequestContext.create(this.orm.em, () =>
                this.deliveryService.deliver(event, destination)
            );
        } catch (err: unknown) {
            this.logger.warn(
                `delivery failed in-process event=${event.id} destination=${this.destinationId(destination)}: ${String(err)}`
            );
        }
    }

    private destinationId(destination: IDestination): string {
        return destination.kind === 'CHAT'
            ? destination.linkId
            : destination.integrationId;
    }
}
