import { HelperEgressService } from '@app/common/helper/services/helper.egress.service';
import { HelperEncryptionService } from '@app/common/helper/services/helper.encryption.service';
import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { createHmac, randomBytes } from 'crypto';
import {
    INTEGRATION_PLATFORM_EVENT_PREFIX,
    INTEGRATION_WEBHOOK_SECRET_PREFIX,
    INTEGRATION_WEBHOOK_SIGNATURE_HEADER,
    INTEGRATION_WEBHOOK_TIMEOUT_MS,
    INTEGRATION_WEBHOOK_TIMESTAMP_HEADER,
} from '../constants/integration.constant';
import {
    ENUM_INTEGRATION_CAPABILITY,
    ENUM_INTEGRATION_PROVIDER,
} from '../enums/integration.enum';
import { ENUM_INTEGRATION_STATUS_CODE_ERROR } from '../enums/integration.status-code.enum';
import { ENUM_WORKSPACE_EVENT } from '../enums/workspace-event.enum';
import { IntegrationSendError } from '../errors/integration-send.error';
import { IAlertCapable } from '../interfaces/alert-capable.interface';
import { IConnectedIntegration } from '../interfaces/connected-integration.interface';
import { IIntegrationProvider } from '../interfaces/integration-provider.interface';
import { IWorkspaceEvent } from '../interfaces/workspace-event.interface';
import { IntegrationEntity } from '../repository/entities/integration.entity';

const WORKSPACE_EVENTS: string[] = Object.values(ENUM_WORKSPACE_EVENT).filter(
    event => !event.startsWith(INTEGRATION_PLATFORM_EVENT_PREFIX)
);

interface IWebhookInput {
    name?: unknown;
    url?: unknown;
    events?: unknown;
}

/**
 * Signs and POSTs a workspace event to the customer's own URL. The payload
 * carries ids and enums only, never customer message text, and never
 * `recipientIds`.
 */
@Injectable()
export class WebhookIntegrationProvider
    implements IIntegrationProvider, IAlertCapable
{
    readonly type = ENUM_INTEGRATION_PROVIDER.WEBHOOK;
    readonly capabilities = [ENUM_INTEGRATION_CAPABILITY.ALERTS];

    constructor(
        private readonly egress: HelperEgressService,
        private readonly encryption: HelperEncryptionService
    ) {}

    async validate(input: unknown): Promise<IConnectedIntegration> {
        // SAFETY: every field is checked below before it is used.
        const { name, url, events } = (input ?? {}) as IWebhookInput;

        if (typeof name !== 'string' || !name.trim()) {
            throw this.invalid(
                ENUM_INTEGRATION_STATUS_CODE_ERROR.WEBHOOK_URL_INVALID,
                'integration.error.webhookNameInvalid'
            );
        }

        if (typeof url !== 'string' || !this.isHttps(url)) {
            throw this.invalid(
                ENUM_INTEGRATION_STATUS_CODE_ERROR.WEBHOOK_URL_INVALID,
                'integration.error.webhookUrlInvalid'
            );
        }

        if (
            !Array.isArray(events) ||
            events.length === 0 ||
            !events.every(
                event =>
                    typeof event === 'string' &&
                    WORKSPACE_EVENTS.includes(event)
            )
        ) {
            throw this.invalid(
                ENUM_INTEGRATION_STATUS_CODE_ERROR.WEBHOOK_EVENTS_INVALID,
                'integration.error.webhookEventsInvalid'
            );
        }

        return {
            name: name.trim(),
            credential: {
                signingSecret: `${INTEGRATION_WEBHOOK_SECRET_PREFIX}${randomBytes(32).toString('base64url')}`,
            },
            config: { url, events: [...new Set(events)] },
        };
    }

    async activate(): Promise<void> {
        // Nothing to register on the receiver's side.
    }

    async disconnect(): Promise<void> {
        // Nothing to release.
    }

    async sendAlert(
        integration: IntegrationEntity,
        _chatId: string | null,
        event: IWorkspaceEvent,
        url?: string
    ): Promise<void> {
        // SAFETY: the credential was written by validate() as { signingSecret }.
        const { signingSecret } = JSON.parse(
            this.encryption.envelopeDecrypt(integration.credential)
        ) as { signingSecret: string };

        // SAFETY: config.url was checked as an https string by validate().
        const target = integration.config.url as string;

        const body = JSON.stringify({
            id: event.id,
            type: event.type,
            workspaceId: event.workspaceId,
            createdAt: event.createdAt,
            title: event.title,
            message: event.message,
            url,
            data: event.data,
        });

        const timestamp = new Date().toISOString();

        const signature = createHmac('sha256', signingSecret)
            .update(`${timestamp}.${body}`)
            .digest('hex');

        const controller = new AbortController();

        const timer = setTimeout(
            () => controller.abort(),
            INTEGRATION_WEBHOOK_TIMEOUT_MS
        );

        try {
            const res = await this.egress.fetch(target, {
                method: 'POST',
                body,
                headers: {
                    'content-type': 'application/json',
                    [INTEGRATION_WEBHOOK_SIGNATURE_HEADER]: signature,
                    [INTEGRATION_WEBHOOK_TIMESTAMP_HEADER]: timestamp,
                },
                signal: controller.signal,
            });

            if (!res.ok) {
                // Status only: the receiver's body is not ours to store.
                throw new IntegrationSendError('RETRY', `HTTP ${res.status}`);
            }
        } catch (err: unknown) {
            if (err instanceof IntegrationSendError) {
                throw err;
            }

            throw new IntegrationSendError(
                'RETRY',
                controller.signal.aborted
                    ? 'Webhook timed out'
                    : 'Webhook request failed'
            );
        } finally {
            clearTimeout(timer);
        }
    }

    private isHttps(value: string): boolean {
        try {
            return new URL(value).protocol === 'https:';
        } catch {
            return false;
        }
    }

    private invalid(
        statusCode: ENUM_INTEGRATION_STATUS_CODE_ERROR,
        message: string
    ): UnprocessableEntityException {
        return new UnprocessableEntityException({ statusCode, message });
    }
}
