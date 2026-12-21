import { HelperEncryptionService } from '../../../src/common/helper/services/helper.encryption.service';
import { HttpService } from '@nestjs/axios';
import {
    Logger,
    ServiceUnavailableException,
    UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ENUM_INTEGRATION_PROVIDER } from '../../../src/modules/integration/enums/integration.enum';
import { ENUM_WORKSPACE_EVENT } from '../../../src/modules/integration/enums/workspace-event.enum';
import { IntegrationSendError } from '../../../src/modules/integration/errors/integration-send.error';
import { IWorkspaceEvent } from '../../../src/modules/integration/interfaces/workspace-event.interface';
import { TelegramIntegrationProvider } from '../../../src/modules/integration/providers/telegram.integration-provider';
import { WebhookIntegrationProvider } from '../../../src/modules/integration/providers/webhook.integration-provider';
import { IntegrationEntity } from '../../../src/modules/integration/repository/entities/integration.entity';
import { IntegrationProviderRegistry } from '../../../src/modules/integration/services/integration-provider.registry';
import { TelegramBotApiService } from '../../../src/modules/integration/services/telegram-bot-api.service';
import { stub } from './stub.util';

const TOKEN = '123:abcdefghijklmnopqrstuvwxyzABCDEFGHIJ';
const SECRET = 'per-bot-secret';
const BASE = `https://api.telegram.org/bot${TOKEN}`;

const event: IWorkspaceEvent = {
    id: 'evt_1',
    type: ENUM_WORKSPACE_EVENT.CUSTOMER_TAGGED,
    workspaceId: 'ws-1',
    recipientIds: ['u-1'],
    title: 'Tagged',
    message: 'A customer was tagged.',
    actionUrl: '/customers/c-1',
    actionText: 'Open customer',
    data: { customerId: 'c-1' },
    createdAt: '2026-12-21T10:00:00.000Z',
};

const integration = {
    id: 'int-1',
    provider: ENUM_INTEGRATION_PROVIDER.TELEGRAM,
    credential: 'ENCRYPTED',
    config: { username: 'shop_bot' },
} as unknown as IntegrationEntity;

type Post = jest.Mock<Promise<unknown>, [string, Record<string, unknown>?]>;

const configValues: Record<string, string> = {
    'telegram.apiUrl': 'https://api.telegram.org',
    'app.backendUrl': 'https://api.test',
    'app.globalPrefix': '/api',
    'app.urlVersion.prefix': 'v',
    'app.urlVersion.version': '1',
};

function setup() {
    const post: Post = jest.fn().mockResolvedValue({ data: { ok: true } });
    const http = { axiosRef: { post } } as unknown as HttpService;
    const config = {
        get: (key: string) => configValues[key],
    } as unknown as ConfigService;

    const envelopeDecrypt = jest.fn((stored: string) =>
        stored === 'ENCRYPTED'
            ? JSON.stringify({ botToken: TOKEN, webhookSecret: SECRET })
            : stored
    );
    const encryption = {
        envelopeDecrypt,
    } as unknown as HelperEncryptionService;

    const api = new TelegramBotApiService(config, http);
    const provider = new TelegramIntegrationProvider(api, config, encryption);

    return { provider, api, post, envelopeDecrypt };
}

/** What Axios throws: the message and config carry the request URL. */
const axiosError = (status: number, description?: string) =>
    Object.assign(
        new Error(`Request failed with status code ${status} for ${BASE}/x`),
        {
            config: { url: `${BASE}/x` },
            request: { path: `/bot${TOKEN}/x` },
            response: {
                status,
                data: description ? { ok: false, description } : undefined,
            },
        }
    );

describe('TelegramIntegrationProvider.validate', () => {
    it('returns the bot profile and a fresh per-bot webhook secret', async () => {
        const { provider, post } = setup();
        post.mockResolvedValue({
            data: {
                ok: true,
                result: { id: 777, first_name: 'Shop', username: 'shop_bot' },
            },
        });

        const result = await provider.validate({ botToken: TOKEN });

        expect(post).toHaveBeenCalledWith(`${BASE}/getMe`);
        expect(result).toEqual({
            name: 'Shop',
            externalId: '777',
            credential: { botToken: TOKEN, webhookSecret: expect.any(String) },
            config: { username: 'shop_bot' },
        });
        expect(result.credential.webhookSecret).toMatch(/^[A-Za-z0-9_-]{43}$/);

        const again = await provider.validate({ botToken: TOKEN });
        expect(again.credential.webhookSecret).not.toBe(
            result.credential.webhookSecret
        );
    });

    it('does not call setWebhook', async () => {
        const { provider, post } = setup();
        post.mockResolvedValue({
            data: {
                ok: true,
                result: { id: 1, first_name: 'S', username: 'u' },
            },
        });

        await provider.validate({ botToken: TOKEN });

        expect(post).toHaveBeenCalledTimes(1);
        expect(post).not.toHaveBeenCalledWith(
            expect.stringContaining('setWebhook'),
            expect.anything()
        );
    });

    it.each([[undefined], [{}], [{ botToken: 42 }], [{ botToken: 'nope' }]])(
        'rejects a malformed token %j without calling Telegram',
        async input => {
            const { provider, post } = setup();

            await expect(provider.validate(input)).rejects.toMatchObject({
                response: { message: 'integration.error.telegramTokenInvalid' },
            });
            await expect(provider.validate(input)).rejects.toBeInstanceOf(
                UnprocessableEntityException
            );
            expect(post).not.toHaveBeenCalled();
        }
    );

    it.each([401, 404])(
        'rejects a token getMe refuses with %i as invalid',
        async status => {
            const { provider, post } = setup();
            post.mockRejectedValue(axiosError(status, 'Unauthorized'));

            const failing = provider.validate({ botToken: TOKEN });

            await expect(failing).rejects.toBeInstanceOf(
                UnprocessableEntityException
            );
            await expect(failing).rejects.toMatchObject({
                response: { message: 'integration.error.telegramTokenInvalid' },
            });
        }
    );

    it('rejects an ok:false body as an invalid token', async () => {
        const { provider, post } = setup();
        post.mockResolvedValue({ data: { ok: false, description: 'nope' } });

        await expect(
            provider.validate({ botToken: TOKEN })
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it.each([
        ['a 502', axiosError(502)],
        ['a 429', axiosError(429, 'Too Many Requests')],
        ['a network error', new Error('connect ECONNREFUSED')],
    ])('reports %s as unreachable, not as a bad token', async (_, err) => {
        const { provider, post } = setup();
        post.mockRejectedValue(err);

        const failing = provider.validate({ botToken: TOKEN });

        await expect(failing).rejects.toBeInstanceOf(
            ServiceUnavailableException
        );
        await expect(failing).rejects.toMatchObject({
            response: { message: 'integration.error.telegramUnreachable' },
        });
    });
});

describe('TelegramIntegrationProvider.activate', () => {
    it('registers a private-chat webhook with its own secret', async () => {
        const { provider, post } = setup();

        await provider.activate(integration);

        expect(post).toHaveBeenCalledWith(`${BASE}/setWebhook`, {
            url: 'https://api.test/api/v1/public/integrations/telegram/int-1',
            secret_token: 'per-bot-secret',
            allowed_updates: ['message', 'my_chat_member'],
        });
    });

    it('fails when Telegram refuses the webhook', async () => {
        const { provider, post } = setup();
        post.mockRejectedValue(axiosError(400, 'Bad Request: bad webhook'));

        const failing = provider.activate(integration);

        await expect(failing).rejects.toBeInstanceOf(
            UnprocessableEntityException
        );
        await expect(failing).rejects.toMatchObject({
            response: { message: 'integration.error.webhookRejected' },
        });
    });

    it('fails when Telegram answers ok:false', async () => {
        const { provider, post } = setup();
        post.mockResolvedValue({ data: { ok: false, description: 'nope' } });

        await expect(provider.activate(integration)).rejects.toMatchObject({
            response: { message: 'integration.error.webhookRejected' },
        });
    });

    it('reports an unreachable Telegram as unreachable, not as a refusal', async () => {
        const { provider, post } = setup();
        post.mockRejectedValue(axiosError(503));

        await expect(provider.activate(integration)).rejects.toBeInstanceOf(
            ServiceUnavailableException
        );
    });

    it('raises CREDENTIAL_INVALID for a broken credential', async () => {
        const { provider, post, envelopeDecrypt } = setup();
        envelopeDecrypt.mockReturnValue('{not json');

        await expect(provider.activate(integration)).rejects.toMatchObject({
            kind: 'CREDENTIAL_INVALID',
        });
        expect(post).not.toHaveBeenCalled();
    });
});

describe('TelegramIntegrationProvider.disconnect', () => {
    it('deletes the webhook', async () => {
        const { provider, post } = setup();

        await provider.disconnect(integration);

        expect(post).toHaveBeenCalledWith(`${BASE}/deleteWebhook`);
    });

    it('swallows failures and does not log the token', async () => {
        const { provider, post } = setup();
        post.mockRejectedValue(axiosError(500, `down ${TOKEN}`));
        const logged: string[] = [];
        const spies = (['log', 'warn', 'error', 'debug'] as const).map(m =>
            jest
                .spyOn(Logger.prototype, m)
                .mockImplementation((msg: unknown) => {
                    logged.push(String(msg));
                })
        );

        await expect(provider.disconnect(integration)).resolves.toBeUndefined();
        expect(logged.length).toBeGreaterThan(0);
        expect(logged.join('\n')).not.toContain('123:abc');
        spies.forEach(spy => spy.mockRestore());
    });

    it('swallows a broken credential', async () => {
        const { provider, envelopeDecrypt } = setup();
        envelopeDecrypt.mockImplementation(() => {
            throw new Error('bad');
        });
        const warn = jest
            .spyOn(Logger.prototype, 'warn')
            .mockImplementation(() => undefined);

        await expect(provider.disconnect(integration)).resolves.toBeUndefined();
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });
});

describe('TelegramIntegrationProvider.sendAlert', () => {
    it('sends plain text with one link button', async () => {
        const { provider, post } = setup();

        await provider.sendAlert(
            integration,
            '99',
            { ...event, title: 'Tag <b>VIP_*' },
            'https://app.test/x'
        );

        expect(post).toHaveBeenCalledWith(`${BASE}/sendMessage`, {
            chat_id: '99',
            text: `Tag <b>VIP_*\n${event.message}`,
            reply_markup: {
                inline_keyboard: [
                    [{ text: event.actionText, url: 'https://app.test/x' }],
                ],
            },
        });
        expect(post.mock.calls[0][1]).not.toHaveProperty('parse_mode');
    });

    it('writes a non-https link as text instead of a button', async () => {
        const { provider, post } = setup();

        await provider.sendAlert(
            integration,
            '99',
            event,
            'http://localhost:3000/x'
        );

        const body = post.mock.calls[0][1] as { text: string };
        expect(body.text).toBe(
            `${event.title}\n${event.message}\nhttp://localhost:3000/x`
        );
        expect(body).not.toHaveProperty('reply_markup');
    });

    it('writes the link as text when there is no button label', async () => {
        const { provider, post } = setup();

        await provider.sendAlert(
            integration,
            '99',
            { ...event, actionText: undefined },
            'https://app.test/x'
        );

        const body = post.mock.calls[0][1] as { text: string };
        expect(body.text.endsWith('\nhttps://app.test/x')).toBe(true);
        expect(body).not.toHaveProperty('reply_markup');
    });

    it('sends text only when there is no link', async () => {
        const { provider, post } = setup();

        await provider.sendAlert(integration, '99', event);

        expect(post.mock.calls[0][1]).toEqual({
            chat_id: '99',
            text: `${event.title}\n${event.message}`,
        });
    });

    it('never sends an empty button label', async () => {
        const { provider, post } = setup();

        await provider.sendAlert(
            integration,
            '99',
            { ...event, actionText: '' },
            'https://app.test/x'
        );

        expect(post.mock.calls[0][1]).not.toHaveProperty('reply_markup');
    });

    it('requires a chat id', async () => {
        const { provider, post } = setup();

        await expect(
            provider.sendAlert(integration, null, event)
        ).rejects.toMatchObject({ kind: 'RECIPIENT_GONE' });
        expect(post).not.toHaveBeenCalled();
    });

    it.each([
        [403, undefined, 'RECIPIENT_GONE'],
        [401, undefined, 'CREDENTIAL_INVALID'],
        [429, undefined, 'RETRY'],
        [502, undefined, 'RETRY'],
        [400, 'Bad Request: chat not found', 'RECIPIENT_GONE'],
        [400, 'Bad Request: CHAT NOT FOUND', 'RECIPIENT_GONE'],
        [400, "Bad Request: can't parse entities", 'RETRY'],
    ])('maps %i %s to %s', async (status, description, kind) => {
        const { provider, post } = setup();
        post.mockRejectedValue(axiosError(status, description));

        const sending = provider.sendAlert(integration, '99', event);

        await expect(sending).rejects.toBeInstanceOf(IntegrationSendError);
        await expect(sending).rejects.toMatchObject({ kind });
    });

    it('maps a network failure to RETRY', async () => {
        const { provider, post } = setup();
        post.mockRejectedValue(new Error(`timeout of 10000ms for ${BASE}`));

        await expect(
            provider.sendAlert(integration, '99', event)
        ).rejects.toMatchObject({ kind: 'RETRY' });
    });

    it.each(['{"botToken": 5}', 'null', `{not json ${TOKEN}`])(
        'raises CREDENTIAL_INVALID for a credential that decrypts to %s',
        async plain => {
            const { provider, post, envelopeDecrypt } = setup();
            envelopeDecrypt.mockReturnValue(plain);

            const err = await provider
                .sendAlert(integration, '99', event)
                .catch((e: unknown) => e);

            expect(err).toMatchObject({ kind: 'CREDENTIAL_INVALID' });
            expect((err as Error).stack).not.toContain('123:abc');
            expect(post).not.toHaveBeenCalled();
        }
    );

    describe('when the encryption key is wrong', () => {
        const keyed = (key?: string) =>
            new HelperEncryptionService({
                get: (name: string) =>
                    name === 'oauth.tokenEncryptKey' ? key : undefined,
            } as unknown as ConfigService);

        const stored = keyed('a'.repeat(64)).envelopeEncrypt(
            JSON.stringify({ botToken: TOKEN, webhookSecret: SECRET })
        );

        const sendWith = (key?: string) => {
            const { post, api } = setup();
            const provider = new TelegramIntegrationProvider(
                api,
                stub<ConfigService>({ get: () => undefined }),
                keyed(key)
            );

            return {
                post,
                sending: provider.sendAlert(
                    { ...integration, credential: stored } as IntegrationEntity,
                    '99',
                    event
                ),
            };
        };

        it.each([
            ['another key', 'b'.repeat(64)],
            ['no key', undefined],
        ])('retries with %s, so the bot stays connected', async (_, key) => {
            const { post, sending } = sendWith(key);
            const err = await sending.catch((e: unknown) => e);

            expect(err).toBeInstanceOf(IntegrationSendError);
            expect(err).toMatchObject({ kind: 'RETRY' });
            expect(err).not.toHaveProperty('cause');
            expect((err as Error).stack).not.toContain('123:abc');
            expect((err as Error).stack).not.toContain(stored);
            expect(post).not.toHaveBeenCalled();
        });

        it('sends again once the key is back', async () => {
            const { post, sending } = sendWith('a'.repeat(64));

            await expect(sending).resolves.toBeUndefined();
            expect(post).toHaveBeenCalledTimes(1);
        });
    });

    it.each([
        ['an axios error', axiosError(500, `oops ${TOKEN} here`)],
        ['a network error', new Error(`ECONNRESET ${BASE}/sendMessage`)],
        ['a 400 with the token in the description', axiosError(400, TOKEN)],
    ])('never puts the token in the error for %s', async (_, err) => {
        const { provider, post } = setup();
        post.mockRejectedValue(err);

        let caught: unknown;
        try {
            await provider.sendAlert(integration, '99', event);
        } catch (e) {
            caught = e;
        }

        expect(caught).toBeInstanceOf(IntegrationSendError);
        const error = caught as IntegrationSendError & { cause?: unknown };
        expect(error.message).not.toContain('123:abc');
        expect(error.cause).toBeUndefined();
        expect(JSON.stringify(error)).not.toContain('123:abc');
        expect(error.stack).not.toContain('123:abc');
    });
});

describe('IntegrationProviderRegistry', () => {
    it('serves the Telegram provider', () => {
        const { provider } = setup();
        const registry = new IntegrationProviderRegistry(
            {
                type: ENUM_INTEGRATION_PROVIDER.WEBHOOK,
            } as unknown as WebhookIntegrationProvider,
            provider
        );

        expect(registry.get(ENUM_INTEGRATION_PROVIDER.TELEGRAM)).toBe(provider);
    });
});
