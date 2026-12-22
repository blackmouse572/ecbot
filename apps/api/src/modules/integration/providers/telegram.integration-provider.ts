import { HelperEncryptionService } from '@app/common/helper/services/helper.encryption.service';
import {
    Injectable,
    Logger,
    ServiceUnavailableException,
    UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { INTEGRATION_TELEGRAM_TOKEN_PATTERN } from '../constants/integration.constant';
import {
    ENUM_INTEGRATION_CAPABILITY,
    ENUM_INTEGRATION_PROVIDER,
} from '../enums/integration.enum';
import { ENUM_INTEGRATION_STATUS_CODE_ERROR } from '../enums/integration.status-code.enum';
import { IntegrationSendError } from '../errors/integration-send.error';
import { IAlertCapable } from '../interfaces/alert-capable.interface';
import { IConnectedIntegration } from '../interfaces/connected-integration.interface';
import { IIntegrationProvider } from '../interfaces/integration-provider.interface';
import { IWorkspaceEvent } from '../interfaces/workspace-event.interface';
import { IntegrationEntity } from '../repository/entities/integration.entity';
import {
    ITelegramInlineButton,
    TelegramApiError,
    TelegramBotApiService,
} from '../services/telegram-bot-api.service';

interface ITelegramCredential {
    botToken: string;
    webhookSecret: string;
}

/**
 * Sends alerts to the workspace's own Telegram bot, in private chats only.
 * Alerts inform and carry one link; nothing typed in the chat is acted on.
 */
@Injectable()
export class TelegramIntegrationProvider
    implements IIntegrationProvider, IAlertCapable
{
    readonly type = ENUM_INTEGRATION_PROVIDER.TELEGRAM;
    readonly capabilities = [ENUM_INTEGRATION_CAPABILITY.ALERTS];

    private readonly logger = new Logger(TelegramIntegrationProvider.name);

    constructor(
        private readonly api: TelegramBotApiService,
        private readonly config: ConfigService,
        private readonly encryption: HelperEncryptionService
    ) {}

    async validate(input: unknown): Promise<IConnectedIntegration> {
        // SAFETY: the field is checked below before it is used.
        const { botToken } = (input ?? {}) as { botToken?: unknown };

        if (
            typeof botToken !== 'string' ||
            !INTEGRATION_TELEGRAM_TOKEN_PATTERN.test(botToken)
        ) {
            throw this.tokenInvalid();
        }

        try {
            const bot = await this.api.getMe(botToken);

            return {
                name: bot.name,
                externalId: bot.id,
                credential: {
                    botToken,
                    webhookSecret: randomBytes(32).toString('base64url'),
                },
                config: { username: bot.username },
            };
        } catch (err: unknown) {
            // A 4xx other than 429 means Telegram answered and refused the
            // token. Anything else says nothing about the token.
            if (this.isRefusal(err)) {
                throw this.tokenInvalid();
            }

            throw this.unreachable();
        }
    }

    async activate(integration: IntegrationEntity): Promise<void> {
        const { botToken, webhookSecret } = this.credentialOf(integration);

        try {
            await this.api.setWebhook(
                botToken,
                this.webhookUrl(integration.id),
                webhookSecret
            );
        } catch (err: unknown) {
            if (this.isRefusal(err)) {
                throw new UnprocessableEntityException({
                    statusCode:
                        ENUM_INTEGRATION_STATUS_CODE_ERROR.TELEGRAM_WEBHOOK_REJECTED,
                    message: 'integration.error.webhookRejected',
                });
            }

            throw this.unreachable();
        }
    }

    async disconnect(integration: IntegrationEntity): Promise<void> {
        try {
            const { botToken } = this.credentialOf(integration);

            await this.api.deleteWebhook(botToken);
        } catch (err: unknown) {
            // Only what Telegram said, never the error object: see
            // TelegramApiError.
            const reason =
                err instanceof TelegramApiError
                    ? err.message
                    : 'credential unreadable';

            this.logger.warn(
                `Telegram deleteWebhook failed for integration ${integration.id}: ${reason}`
            );
        }
    }

    async sendAlert(
        integration: IntegrationEntity,
        chatId: string | null,
        event: IWorkspaceEvent,
        url?: string
    ): Promise<void> {
        if (!chatId) {
            throw new IntegrationSendError(
                'RECIPIENT_GONE',
                'No Telegram chat to send to'
            );
        }

        const { botToken } = this.credentialOf(integration);

        let text = `${event.title}\n${event.message}`;
        let button: ITelegramInlineButton | undefined;

        if (url) {
            if (this.isHttps(url) && event.actionText) {
                button = { text: event.actionText, url };
            } else {
                // Telegram only accepts https buttons, and a button needs a
                // label: the link goes in the text instead.
                text += `\n${url}`;
            }
        }

        try {
            await this.api.sendMessage(botToken, chatId, text, button);
        } catch (err: unknown) {
            throw this.toSendError(err);
        }
    }

    private toSendError(err: unknown): IntegrationSendError {
        if (!(err instanceof TelegramApiError)) {
            return new IntegrationSendError('RETRY', 'Telegram request failed');
        }

        const message = err.message;

        switch (err.status) {
            case 403:
                return new IntegrationSendError('RECIPIENT_GONE', message);
            case 401:
                return new IntegrationSendError('CREDENTIAL_INVALID', message);
            case 400:
                return new IntegrationSendError(
                    /chat not found/i.test(err.description)
                        ? 'RECIPIENT_GONE'
                        : 'RETRY',
                    message
                );
            default:
                return new IntegrationSendError('RETRY', message);
        }
    }

    private credentialOf(integration: IntegrationEntity): ITelegramCredential {
        const plain = this.decrypt(integration);

        try {
            // SAFETY: shape is verified right below.
            const parsed = JSON.parse(
                plain
            ) as Partial<ITelegramCredential> | null;

            if (
                typeof parsed?.botToken === 'string' &&
                typeof parsed.webhookSecret === 'string'
            ) {
                return {
                    botToken: parsed.botToken,
                    webhookSecret: parsed.webhookSecret,
                };
            }
        } catch {
            // Fall through: nothing from the failure is worth keeping.
        }

        throw new IntegrationSendError(
            'CREDENTIAL_INVALID',
            'Telegram credential is unreadable'
        );
    }

    /**
     * A failure to decrypt is about our key, not the bot's token: retrying
     * keeps every bot connected while a deploy has the wrong key.
     */
    private decrypt({ credential }: IntegrationEntity): string {
        try {
            return this.encryption.envelopeDecrypt(credential);
        } catch {
            throw new IntegrationSendError(
                'RETRY',
                'Telegram credential could not be decrypted'
            );
        }
    }

    private webhookUrl(integrationId: string): string {
        const backendUrl = this.config.get<string>('app.backendUrl') ?? '';
        const prefix = this.config.get<string>('app.globalPrefix') ?? '';
        const versionPrefix =
            this.config.get<string>('app.urlVersion.prefix') ?? '';
        const version = this.config.get<string>('app.urlVersion.version') ?? '';

        return `${backendUrl}${prefix}/${versionPrefix}${version}/public/integrations/telegram/${integrationId}`;
    }

    private isRefusal(err: unknown): boolean {
        return (
            err instanceof TelegramApiError &&
            err.status !== undefined &&
            err.status >= 400 &&
            err.status < 500 &&
            err.status !== 429
        );
    }

    private isHttps(value: string): boolean {
        try {
            return new URL(value).protocol === 'https:';
        } catch {
            return false;
        }
    }

    private tokenInvalid(): UnprocessableEntityException {
        return new UnprocessableEntityException({
            statusCode:
                ENUM_INTEGRATION_STATUS_CODE_ERROR.TELEGRAM_TOKEN_INVALID,
            message: 'integration.error.telegramTokenInvalid',
        });
    }

    private unreachable(): ServiceUnavailableException {
        return new ServiceUnavailableException({
            statusCode: ENUM_INTEGRATION_STATUS_CODE_ERROR.TELEGRAM_UNREACHABLE,
            message: 'integration.error.telegramUnreachable',
        });
    }
}
