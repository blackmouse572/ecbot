import type { NodeOptions } from '@sentry/nestjs';
import * as Sentry from '@sentry/nestjs';
import { createServer, request, Server } from 'node:http';
import { AddressInfo } from 'node:net';

type SentryTransport = ReturnType<NonNullable<NodeOptions['transport']>>;
type Envelope = Parameters<SentryTransport['send']>[0];

const mockSent: Envelope[] = [];
let mockOptions: NodeOptions;

// The real SDK with the options of instrument.ts; only sending is replaced,
// and every request is traced.
jest.mock('@sentry/nestjs', () => {
    const actual = jest.requireActual('@sentry/nestjs');

    return {
        ...actual,
        init: (options: NodeOptions) => {
            mockOptions = options;

            return actual.init({
                ...options,
                tracesSampler: () => 1,
                transport: (): SentryTransport => ({
                    send: async envelope => {
                        mockSent.push(envelope);

                        return { statusCode: 200 };
                    },
                    flush: async () => true,
                }),
            });
        },
    };
});
// Both read the environment, which a unit test does not have.
jest.mock('../src/configs/app.config', () => ({
    __esModule: true,
    default: () => ({ env: 'local', version: 'test' }),
}));
jest.mock('../src/configs/debug.config', () => ({
    __esModule: true,
    default: () => ({ sentry: { dsn: 'https://public@sentry.test/1' } }),
}));

const SECRETS = {
    botToken: '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw0',
    password: 'hunter2-password',
    bearer: 'short.jwt.value',
    apiKey: 'client-key:client-secret',
    webhookSecret: 'per-bot-webhook-secret',
    cookie: 'session-cookie-value',
    query: 'short-query-token',
};

describe('what leaves the process for an incoming request', () => {
    let server: Server;
    let seen: Sentry.Event[];
    const listeners = process.listeners('unhandledRejection');

    beforeAll(async () => {
        await import('../src/instrument');

        // Runs before beforeSend: the event as the SDK built it.
        Sentry.addEventProcessor(event => {
            seen.push(structuredClone({ request: event.request }));

            return event;
        });

        server = createServer((req, res) => {
            // The SDK captures a body as the app reads it, chunk by chunk.
            req.on('data', () => undefined).on('end', () => {
                Sentry.captureException(new Error('boom'));
                res.statusCode = 500;
                res.end();
            });
        });
        await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
    });

    beforeEach(() => {
        seen = [];
        mockSent.length = 0;
    });

    afterAll(async () => {
        await new Promise(done => server.close(done));
        await Sentry.close(0);
        process
            .listeners('unhandledRejection')
            .filter(listener => !listeners.includes(listener))
            .forEach(listener => process.off('unhandledRejection', listener));
    });

    const post = (path: string) =>
        new Promise<void>((resolve, reject) => {
            const body = JSON.stringify({
                botToken: SECRETS.botToken,
                password: SECRETS.password,
            });

            const req = request(
                {
                    host: '127.0.0.1',
                    port: (server.address() as AddressInfo).port,
                    path,
                    method: 'POST',
                    headers: {
                        'content-type': 'application/json',
                        'content-length': Buffer.byteLength(body),
                        authorization: `Bearer ${SECRETS.bearer}`,
                        'x-api-key': SECRETS.apiKey,
                        'x-telegram-bot-api-secret-token':
                            SECRETS.webhookSecret,
                        cookie: `session=${SECRETS.cookie}`,
                    },
                },
                res => res.resume().on('end', resolve)
            );
            req.on('error', reject);
            req.end(body);
        });

    const itemTypes = () =>
        mockSent.flatMap(([, items]) =>
            (items as [{ type: string }, unknown][]).map(([{ type }]) => type)
        );

    it('sends an error and a transaction without any secret in them', async () => {
        await post(`/v1/connect?token=${SECRETS.query}`);
        await Sentry.flush(2000);

        expect(itemTypes()).toEqual(
            expect.arrayContaining(['event', 'transaction'])
        );
        const all = JSON.stringify(mockSent);
        expect(all).toContain('/v1/connect?token=***');
        for (const secret of Object.values(SECRETS)) {
            expect(all).not.toContain(secret);
        }
    });

    it('never reads the body, but still reads the rest of the request', async () => {
        await post('/v1/connect');
        await Sentry.flush(2000);

        const incoming = seen.filter(event => event.request?.headers);
        expect(incoming.length).toBeGreaterThan(0);
        for (const { request: captured } of incoming) {
            expect(captured).toMatchObject({ method: 'POST' });
            expect(captured?.data).toBeUndefined();
        }
    });

    it('changes only the integrations it means to change', () => {
        const defaults = Sentry.getDefaultIntegrations(mockOptions);
        const { integrations } = mockOptions;
        if (typeof integrations !== 'function') throw new Error('not set');

        const names = integrations(defaults).map(({ name }) => name);

        expect([...names].sort()).toEqual(
            defaults
                .map(({ name }) => name)
                .filter(name => name !== 'OnUnhandledRejection')
                .sort()
        );
    });

    it('still drops an event from an excluded route, by its url', async () => {
        const excluded = { type: undefined, request: { url: '/api/health' } };
        const kept = {
            type: undefined,
            request: { url: '/api/v1/user?token=abc' },
        };

        expect(await mockOptions.beforeSend?.(excluded, {})).toBeNull();
        expect(await mockOptions.beforeSend?.(kept, {})).toMatchObject({
            request: { url: '/api/v1/user?token=***' },
        });
    });
});
