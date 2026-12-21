import { MessageService } from '@app/common/message/services/message.service';
import {
    NotificationPriority,
    NotificationType,
} from '@app/modules/notification/enums/notification.enum';
import { NotificationService } from '@app/modules/notification/services/notification.service';
import {
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { ENUM_USER_STATUS } from '@app/modules/user/enums/user.enum';
import { UserEntity } from '@app/modules/user/repository/entities/user.entity';
import { WorkspaceMemberRepository } from '@app/modules/workspace/repository/repositories/workspace-member.repository';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    INTEGRATION_UNEXPECTED_ERROR,
    INTEGRATION_WEBHOOK_DISABLE_AFTER_MS,
} from '../constants/integration.constant';
import {
    ENUM_INTEGRATION_CHAT_LINK_STATUS,
    ENUM_INTEGRATION_PROVIDER,
    ENUM_INTEGRATION_STATUS,
} from '../enums/integration.enum';
import { IntegrationSendError } from '../errors/integration-send.error';
import { IDestination } from '../interfaces/integration-destination.interface';
import { IWorkspaceEvent } from '../interfaces/workspace-event.interface';
import { IntegrationChatLinkEntity } from '../repository/entities/integration-chat-link.entity';
import { IntegrationEntity } from '../repository/entities/integration.entity';
import { IntegrationChatLinkRepository } from '../repository/repositories/integration-chat-link.repository';
import { IntegrationRepository } from '../repository/repositories/integration.repository';
import { canReadEvent } from '../utils/can-read-event.util';
import { mergeMemberships } from '../utils/merge-memberships.util';
import { roleCoversSubject } from '../utils/role-covers-subject.util';
import { webhookSubscribes } from '../utils/webhook-subscribes.util';
import { IntegrationProviderRegistry } from './integration-provider.registry';

interface IDeliveryTarget {
    integration: IntegrationEntity;
    /** Only for a chat destination. */
    link?: IntegrationChatLinkEntity;
}

/**
 * Sends one event to one destination. Time may have passed since the
 * fan-out, so it checks again who may read the event, then keeps the
 * integration's health.
 */
@Injectable()
export class IntegrationDeliveryService {
    private readonly logger = new Logger(IntegrationDeliveryService.name);

    constructor(
        private readonly integrationRepository: IntegrationRepository,
        private readonly chatLinkRepository: IntegrationChatLinkRepository,
        private readonly workspaceMemberRepository: WorkspaceMemberRepository,
        private readonly providerRegistry: IntegrationProviderRegistry,
        private readonly notificationService: NotificationService,
        private readonly messageService: MessageService,
        private readonly configService: ConfigService
    ) {}

    /**
     * Resolves when sent or when there is nothing left to do. Rejects with a
     * RETRY `IntegrationSendError` when another try may work.
     */
    async deliver(
        event: IWorkspaceEvent,
        destination: IDestination
    ): Promise<void> {
        const target =
            destination.kind === 'CHAT'
                ? await this.findChatTarget(event, destination.linkId)
                : await this.findWebhookTarget(
                      event,
                      destination.integrationId
                  );

        if (!target) {
            this.logger.debug(
                `delivery skipped event=${event.id} ${JSON.stringify(destination)}`
            );

            return;
        }

        const { integration, link } = target;

        try {
            await this.providerRegistry
                .get(integration.provider)
                .sendAlert(
                    integration,
                    link?.externalChatId ?? null,
                    event,
                    this.eventUrl(event)
                );
        } catch (err: unknown) {
            await this.handleFailure(target, err);

            return;
        }

        try {
            await this.integrationRepository.markDelivered(
                integration.id,
                new Date()
            );
        } catch (err: unknown) {
            // The alert is out: failing here would only send it again.
            this.logger.warn(
                `delivery not recorded integration=${integration.id}: ${String(err)}`
            );
        }
    }

    private async findWebhookTarget(
        event: IWorkspaceEvent,
        integrationId: string
    ): Promise<IDeliveryTarget | null> {
        const integration = await this.integrationRepository.findOne(
            {
                id: integrationId,
                status: ENUM_INTEGRATION_STATUS.ACTIVE,
                deleted: false,
            },
            { populate: ['workspace.owner'] }
        );

        return integration && webhookSubscribes(integration, event.type)
            ? { integration }
            : null;
    }

    private async findChatTarget(
        event: IWorkspaceEvent,
        linkId: string
    ): Promise<IDeliveryTarget | null> {
        const link = await this.chatLinkRepository.findOne(
            {
                id: linkId,
                status: ENUM_INTEGRATION_CHAT_LINK_STATUS.ACTIVE,
                deleted: false,
            },
            { populate: ['integration.workspace.owner', 'user.role'] }
        );

        if (!link || link.mutedEvents.includes(event.type)) return null;

        const { integration } = link;

        if (
            integration.status !== ENUM_INTEGRATION_STATUS.ACTIVE ||
            integration.deleted
        ) {
            return null;
        }

        return (await this.mayReceive(event, link))
            ? { integration, link }
            : null;
    }

    private async mayReceive(
        event: IWorkspaceEvent,
        { integration, user }: IntegrationChatLinkEntity
    ): Promise<boolean> {
        if (!this.isActiveUser(user)) return false;

        const { workspace } = integration;

        // The admin bot: same rule as the System settings page.
        if (!workspace) {
            return (
                user.role.isActive &&
                user.role.type === ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN
            );
        }

        // Every active row, not `findByWorkspaceAndUser`: a person has one
        // row per role, and keeps the old inactive row when they join again.
        const memberships = await this.workspaceMemberRepository.find(
            {
                workspace: workspace.id,
                user: user.id,
                isActive: true,
                deleted: false,
            },
            { populate: ['role'] }
        );

        return canReadEvent(
            event.type,
            mergeMemberships(memberships),
            workspace.owner.id,
            user.id
        );
    }

    private async handleFailure(
        { integration, link }: IDeliveryTarget,
        err: unknown
    ): Promise<void> {
        const failure = this.toSendError(integration, err);
        const now = new Date();

        if (failure.kind === 'RECIPIENT_GONE') {
            if (link) {
                await this.chatLinkRepository.markInactive(
                    link.id,
                    link.externalChatId
                );
            }

            return;
        }

        if (failure.kind === 'CREDENTIAL_INVALID') {
            const changed =
                await this.integrationRepository.markCredentialInvalid(
                    integration,
                    failure.message,
                    now
                );

            if (changed) {
                await this.tellManagers(integration, 'credentialInvalid');
            }

            return;
        }

        if (integration.provider === ENUM_INTEGRATION_PROVIDER.WEBHOOK) {
            const disabled =
                await this.integrationRepository.disableFailingWebhook(
                    integration,
                    failure.message,
                    new Date(
                        now.getTime() - INTEGRATION_WEBHOOK_DISABLE_AFTER_MS
                    ),
                    now
                );

            if (disabled) {
                await this.tellManagers(integration, 'webhookDisabled');

                return;
            }
        }

        await this.integrationRepository.markFailing(
            integration,
            failure.message,
            now
        );
        this.logger.warn(
            `delivery failed integration=${integration.id}: ${failure.message}`
        );
        throw failure;
    }

    /**
     * An error a provider did not classify is retried. Its text is dropped,
     * not logged: it can quote the credential (a JSON parse error does).
     */
    private toSendError(
        integration: IntegrationEntity,
        err: unknown
    ): IntegrationSendError {
        if (err instanceof IntegrationSendError) return err;

        this.logger.error(
            `unexpected ${err instanceof Error ? err.name : typeof err} from ${integration.provider} integration=${integration.id}`
        );

        return new IntegrationSendError('RETRY', INTEGRATION_UNEXPECTED_ERROR);
    }

    /**
     * Bell notice to everyone who can fix the integration. It emits no event,
     * so a failure cannot loop, and never throws, so it cannot repeat a
     * delivery.
     */
    private async tellManagers(
        integration: IntegrationEntity,
        notice: 'credentialInvalid' | 'webhookDisabled'
    ): Promise<void> {
        const { workspace } = integration;

        if (!workspace) {
            this.logger.error(
                `platform integration stopped (${notice}) integration=${integration.id}`
            );

            return;
        }

        try {
            const members =
                await this.workspaceMemberRepository.findActiveByWorkspace(
                    workspace.id
                );

            const people = [
                workspace.owner,
                ...members.flatMap(({ role, user }) =>
                    roleCoversSubject(role, ENUM_POLICY_SUBJECT.INTEGRATION)
                        ? [user]
                        : []
                ),
            ];

            const managerIds = new Set(
                people.flatMap(user =>
                    this.isActiveUser(user) ? [user.id] : []
                )
            );

            for (const managerId of managerIds) {
                await this.tellManager(managerId, integration, notice);
            }
        } catch (err: unknown) {
            this.logger.warn(
                `managers not told (${notice}) integration=${integration.id}: ${String(err)}`
            );
        }
    }

    private async tellManager(
        recipient: string,
        { id, name, workspace }: IntegrationEntity,
        notice: 'credentialInvalid' | 'webhookDisabled'
    ): Promise<void> {
        try {
            await this.notificationService.create({
                title: this.messageService.setMessage(
                    `integration.notice.${notice}.title`,
                    { properties: { name } }
                ),
                message: this.messageService.setMessage(
                    `integration.notice.${notice}.message`
                ),
                type: NotificationType.ERROR,
                priority: NotificationPriority.HIGH,
                recipient,
                workspace: workspace.id,
                metadata: {
                    actionUrl: `/${workspace.slug}/settings/integrations`,
                    data: { kind: 'integration', integrationId: id },
                },
            });
        } catch (err: unknown) {
            this.logger.warn(
                `manager ${recipient} not told (${notice}) integration=${id}: ${String(err)}`
            );
        }
    }

    /**
     * Undefined when there is nothing to open. A platform event already
     * carries its full link: only whoever raises it knows the admin app.
     */
    private eventUrl(event: IWorkspaceEvent): string | undefined {
        if (event.workspaceId === null) return event.actionUrl;

        const homeUrl = this.configService.get<string>('home.url');

        return homeUrl && event.actionUrl
            ? `${homeUrl.replace(/\/+$/, '')}${event.actionUrl}`
            : undefined;
    }

    private isActiveUser(user: UserEntity): boolean {
        return user.status === ENUM_USER_STATUS.ACTIVE && !user.deleted;
    }
}
