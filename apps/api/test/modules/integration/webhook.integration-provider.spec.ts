import { createHmac } from 'crypto';
import { EgressBlockedError } from '../../../src/common/helper/services/helper.egress.service';
import { HelperEgressService } from '../../../src/common/helper/services/helper.egress.service';
import { HelperEncryptionService } from '../../../src/common/helper/services/helper.encryption.service';
import { ENUM_INTEGRATION_PROVIDER } from '../../../src/modules/integration/enums/integration.enum';
import { ENUM_INTEGRATION_STATUS_CODE_ERROR } from '../../../src/modules/integration/enums/integration.status-code.enum';
import { ENUM_WORKSPACE_EVENT } from '../../../src/modules/integration/enums/workspace-event.enum';
import { IntegrationSendError } from '../../../src/modules/integration/errors/integration-send.error';
import { IWorkspaceEvent } from '../../../src/modules/integration/interfaces/workspace-event.interface';
import { TelegramIntegrationProvider } from '../../../src/modules/integration/providers/telegram.integration-provider';
import { WebhookIntegrationProvider } from '../../../src/modules/integration/providers/webhook.integration-provider';
import { IntegrationEntity } from '../../../src/modules/integration/repository/entities/integration.entity';
import { IntegrationProviderRegistry } from '../../../src/modules/integration/services/integration-provider.registry';

const SECRET = 'whsec_test-secret';

const event: IWorkspaceEvent = {
    id: 'evt_1',
    type: ENUM_WORKSPACE_EVENT.CONVERSATION_HANDOFF,
    workspaceId: 'ws-1',
    recipientIds: ['u-1', 'u-2'],
    title: 'Needs a person',
    message: 'A customer asked for a person.',
    actionUrl: '/conversations/c-1',
    data: { conversationId: 'c-1' },
    createdAt: '2026-12-21T10:00:00.000Z',
};

const integration = {
    id: 'int-1',
    provider: ENUM_INTEGRATION_PROVIDER.WEBHOOK,
    credential: 'ENCRYPTED',
    config: {
        url: 'https://hooks.example.com/a',
        events: [ENUM_WORKSPACE_EVENT.CONVERSATION_HANDOFF],
    },
} as unknown as IntegrationEntity;

type FetchInit = {
    method: string;
    body: string;
    headers: Record<string, string>;
    signal: AbortSignal;
};

function setup() {
    const fetch = jest.fn<Promise<Response>, [string, FetchInit]>();
    const egress = { fetch } as unknown as HelperEgressService;

    const envelopeDecrypt = jest.fn((stored: string) =>
        stored === 'ENCRYPTED'
            ? JSON.stringify({ signingSecret: SECRET })
            : stored
    );

    const encryption = {
        envelopeDecrypt,
    } as unknown as HelperEncryptionService;

    const provider = new WebhookIntegrationProvider(egress, encryption);

    return { provider, fetch, envelopeDecrypt };
}

const longUrl = (length: number) =>
    'https://hooks.example.com/'.padEnd(length, 'a');

const respond = (status: number) =>
    ({ ok: status >= 200 && status < 300, status }) as Response;

describe('WebhookIntegrationProvider.sendAlert', () => {
    it('signs timestamp.body with HMAC-SHA256', async () => {
        const { provider, fetch } = setup();
        fetch.mockResolvedValue(respond(200));

        await provider.sendAlert(
            integration,
            null,
            event,
            'https://app.test/x'
        );

        const [url, init] = fetch.mock.calls[0];
        expect(url).toBe('https://hooks.example.com/a');
        const ts = init.headers['x-eccho-timestamp'];

        const expected = createHmac('sha256', SECRET)
            .update(`${ts}.${init.body}`)
            .digest('hex');

        expect(init.headers['x-eccho-signature']).toBe(expected);
        expect(JSON.parse(init.body)).toEqual({
            id: event.id,
            type: 'conversation.handoff',
            workspaceId: 'ws-1',
            createdAt: event.createdAt,
            title: event.title,
            message: event.message,
            url: 'https://app.test/x',
            data: { conversationId: 'c-1' },
        });
    });

    it('never sends recipientIds', async () => {
        const { provider, fetch } = setup();
        fetch.mockResolvedValue(respond(200));

        await provider.sendAlert(integration, null, event);

        const body = JSON.parse(fetch.mock.calls[0][1].body);
        expect(body).not.toHaveProperty('recipientIds');
        expect(fetch.mock.calls[0][1].body).not.toContain('u-1');
    });

    it.each([500, 404])(
        'maps a %i to RETRY without the secret',
        async status => {
            const { provider, fetch } = setup();
            fetch.mockResolvedValue(respond(status));

            const sending = provider.sendAlert(integration, null, event);

            await expect(sending).rejects.toBeInstanceOf(IntegrationSendError);
            await expect(sending).rejects.toMatchObject({
                kind: 'RETRY',
                message: `HTTP ${status}`,
            });
        }
    );

    it('maps a blocked or failed request to RETRY', async () => {
        const { provider, fetch } = setup();
        fetch.mockRejectedValue(new EgressBlockedError(`blocked ${SECRET}`));

        const sending = provider.sendAlert(integration, null, event);

        await expect(sending).rejects.toMatchObject({
            kind: 'RETRY',
            message: 'Webhook request failed',
        });
    });

    it('gives up after 10 seconds', async () => {
        jest.useFakeTimers();

        try {
            const { provider, fetch } = setup();
            let signal: AbortSignal | undefined;
            fetch.mockImplementation(
                (_url, init) =>
                    new Promise<Response>((_resolve, reject) => {
                        signal = init.signal;
                        init.signal.addEventListener('abort', () =>
                            reject(new Error('aborted'))
                        );
                    })
            );

            const result = provider
                .sendAlert(integration, null, event)
                .catch((e: unknown) => e);

            await jest.advanceTimersByTimeAsync(10_000);
            const err = await result;

            expect(signal?.aborted).toBe(true);
            expect(err).toBeInstanceOf(IntegrationSendError);
            expect((err as IntegrationSendError).kind).toBe('RETRY');
        } finally {
            jest.useRealTimers();
        }
    });
});

/** The real egress service: only the network is replaced. */
function setupNetwork(...responses: Response[]) {
    const network = jest.spyOn(global, 'fetch');
    responses.forEach(res => network.mockResolvedValueOnce(res));

    const provider = new WebhookIntegrationProvider(
        new HelperEgressService({ get: () => undefined } as any),
        {
            envelopeDecrypt: () => JSON.stringify({ signingSecret: SECRET }),
        } as unknown as HelperEncryptionService
    );

    return { provider, network };
}

/** A response whose body reports when it is given up unread. */
function withBody(status: number, cancel: () => void, location?: string) {
    return new Response(
        new ReadableStream({
            pull: controller => controller.enqueue(new Uint8Array(8)),
            cancel,
        }),
        { status, headers: location ? { location } : {} }
    );
}

describe('WebhookIntegrationProvider over the network', () => {
    afterEach(() => jest.restoreAllMocks());

    it.each([301, 302, 303, 307, 308])(
        'fails on a %i instead of following it',
        async status => {
            const { provider, network } = setupNetwork(
                withBody(status, jest.fn(), 'https://www.example.com/a'),
                new Response('ok', { status: 200 })
            );

            await expect(
                provider.sendAlert(integration, null, event)
            ).rejects.toMatchObject({
                kind: 'RETRY',
                message: `HTTP ${status}`,
            });

            expect(network.mock.calls.map(([url]) => String(url))).toEqual([
                'https://hooks.example.com/a',
            ]);
        }
    );

    it.each([200, 500])('gives up the unread body of a %i', async status => {
        const cancel = jest.fn();
        const { provider } = setupNetwork(withBody(status, cancel));

        const sending = provider.sendAlert(integration, null, event);
        await (status === 200
            ? expect(sending).resolves.toBeUndefined()
            : expect(sending).rejects.toThrow('HTTP 500'));

        // Cancelling runs through the size cap's stream first.
        await new Promise(resolve => setImmediate(resolve));
        expect(cancel).toHaveBeenCalledTimes(1);
    });

    it('keeps the result when the body cannot be given up', async () => {
        const { provider, fetch } = setup();
        const cancel = jest.fn().mockRejectedValue(new Error('locked'));
        const body = { cancel };

        fetch.mockResolvedValueOnce({ ...respond(200), body } as any);
        await expect(
            provider.sendAlert(integration, null, event)
        ).resolves.toBeUndefined();

        fetch.mockResolvedValueOnce({ ...respond(500), body } as any);
        await expect(
            provider.sendAlert(integration, null, event)
        ).rejects.toMatchObject({ kind: 'RETRY', message: 'HTTP 500' });

        expect(cancel).toHaveBeenCalledTimes(2);
    });
});

describe('WebhookIntegrationProvider.validate', () => {
    const valid = {
        name: 'Ops',
        url: 'https://hooks.example.com/a',
        events: ['conversation.handoff', 'tokens.low'],
    };

    it('returns a generated whsec_ secret, url and events', async () => {
        const { provider } = setup();

        const a = await provider.validate(valid);
        const b = await provider.validate(valid);

        expect(a.name).toBe('Ops');
        expect(a.credential.signingSecret).toMatch(/^whsec_[A-Za-z0-9_-]{43}$/);
        expect(a.credential.signingSecret).not.toBe(b.credential.signingSecret);
        expect(a.config).toEqual({ url: valid.url, events: valid.events });
    });

    it.each([
        ['an http:// url', { ...valid, url: 'http://hooks.example.com/a' }],
        ['a malformed url', { ...valid, url: 'not a url' }],
        ['an empty event list', { ...valid, events: [] }],
        ['an unknown event', { ...valid, events: ['nope'] }],
        ['a missing name', { ...valid, name: ' ' }],
    ])('refuses %s with 422', async (_label, input) => {
        const { provider } = setup();

        await expect(provider.validate(input)).rejects.toMatchObject({
            status: 422,
        });
    });

    it.each([
        ['a username', 'https://shop@hooks.example.com/a'],
        ['a username and password', 'https://shop:pw@hooks.example.com/a'],
        ['only a password', 'https://:pw@hooks.example.com/a'],
        ['2049 characters', longUrl(2049)],
    ])('refuses a url with %s', async (_label, url) => {
        const { provider } = setup();

        await expect(
            provider.validate({ ...valid, url })
        ).rejects.toMatchObject({
            response: {
                statusCode:
                    ENUM_INTEGRATION_STATUS_CODE_ERROR.WEBHOOK_URL_INVALID,
                message: 'integration.error.webhookUrlInvalid',
            },
        });
    });

    it('refuses a name over 100 characters', async () => {
        const { provider } = setup();

        await expect(
            provider.validate({ ...valid, name: 'a'.repeat(101) })
        ).rejects.toMatchObject({
            response: {
                statusCode:
                    ENUM_INTEGRATION_STATUS_CODE_ERROR.WEBHOOK_URL_INVALID,
                message: 'integration.error.webhookNameInvalid',
            },
        });
    });

    it('accepts a name and url at their longest', async () => {
        const { provider } = setup();
        const url = longUrl(2048);

        const result = await provider.validate({
            ...valid,
            name: ` ${'a'.repeat(100)} `,
            url,
        });

        expect(result.name).toBe('a'.repeat(100));
        expect(result.config.url).toBe(url);
    });

    it('refuses platform.* events', async () => {
        const { provider } = setup();

        await expect(
            provider.validate({
                ...valid,
                events: ['conversation.handoff', 'platform.payment_failed'],
            })
        ).rejects.toMatchObject({ status: 422 });
    });
});

describe('WebhookIntegrationProvider lifecycle and registry', () => {
    it('activate and disconnect do nothing and never throw', async () => {
        const { provider, fetch } = setup();

        await expect(provider.activate()).resolves.toBeUndefined();
        await expect(provider.disconnect()).resolves.toBeUndefined();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('registry returns the webhook provider and rejects unknown types', () => {
        const { provider } = setup();
        const registry = new IntegrationProviderRegistry(provider, {
            type: ENUM_INTEGRATION_PROVIDER.TELEGRAM,
        } as unknown as TelegramIntegrationProvider);

        expect(registry.get(ENUM_INTEGRATION_PROVIDER.WEBHOOK)).toBe(provider);
        expect(() =>
            registry.get(ENUM_INTEGRATION_PROVIDER.ZALO_BOT)
        ).toThrow();
    });
});
