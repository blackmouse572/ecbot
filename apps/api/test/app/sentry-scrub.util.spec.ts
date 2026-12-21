import type { ErrorEvent, Event } from '@sentry/nestjs';
import {
    scrubSentryEvent,
    scrubSentryTransaction,
} from '../../src/app/utils/sentry-scrub.util';

const TOKEN = 'EAAB' + 'x'.repeat(60);
// A real bot token: the secret half is 35 characters, under TOKEN_LIKE's 40.
const BOT_TOKEN = '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw0';
const BOT_URL = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
const MASKED_URL = 'https://api.telegram.org/bot***/sendMessage';

describe('scrubSentryEvent', () => {
    it('masks secret-named values in extra and contexts', () => {
        const event = scrubSentryEvent({
            type: undefined,
            extra: { accessToken: 'abc', nested: { client_secret: 's' } },
            contexts: {
                provider_response: { status: 401, code: 'ECONNRESET' },
                request: { headers: { Authorization: 'Bearer abc' } },
            },
        } as ErrorEvent);

        expect(event.extra).toEqual({
            accessToken: '***',
            nested: { client_secret: '***' },
        });
        expect(event.contexts?.request).toEqual({
            headers: { Authorization: '***' },
        });
        // Status and network codes are kept: they group provider failures.
        expect(event.contexts?.provider_response).toEqual({
            status: 401,
            code: 'ECONNRESET',
        });
    });

    it('masks token-like strings in the message and exception values', () => {
        const event = scrubSentryEvent({
            type: undefined,
            message: `Send failed for ${TOKEN}`,
            exception: {
                values: [{ type: 'Error', value: `bad token ${TOKEN}` }],
            },
        } as ErrorEvent);

        expect(event.message).toBe('Send failed for ***');
        expect(event.exception?.values?.[0].value).toBe('bad token ***');
    });

    it('keeps ids and ordinary text', () => {
        const id = '0b9c6f0e-8a7d-4f6e-9b1a-2c3d4e5f6a7b';
        const event = scrubSentryEvent({
            type: undefined,
            message: `Inbound dropped: ${id}`,
        } as ErrorEvent);

        expect(event.message).toBe(`Inbound dropped: ${id}`);
    });

    it('masks runs of 40+ characters and keeps 39', () => {
        const event = scrubSentryEvent({
            type: undefined,
            message: `${'a'.repeat(39)} ${'b'.repeat(40)}`,
        } as ErrorEvent);

        expect(event.message).toBe(`${'a'.repeat(39)} ***`);
    });

    it('masks short secrets in query strings by their parameter name', () => {
        const secret = '0123456789abcdef0123456789abcdef';
        const event = scrubSentryEvent({
            type: undefined,
            message: `GET /oauth?app_id=42&app_secret=${secret}&code=x`,
            exception: {
                values: [{ type: 'Error', value: `?access_token=${secret}` }],
            },
        } as ErrorEvent);

        expect(event.message).toBe(
            'GET /oauth?app_id=42&app_secret=***&code=x'
        );
        expect(event.exception?.values?.[0].value).toBe('?access_token=***');
    });

    it('masks non-string values under secret-named keys', () => {
        const event = scrubSentryEvent({
            type: undefined,
            extra: {
                token: 123456789,
                authorization: ['Bearer abc'],
                tokenCount: null,
            },
        } as ErrorEvent);

        expect(event.extra).toEqual({
            token: '***',
            authorization: '***',
            tokenCount: null,
        });
    });

    it('masks breadcrumb messages and data', () => {
        const event = scrubSentryEvent({
            type: undefined,
            breadcrumbs: [
                {
                    category: 'console',
                    message: `fetch failed ${TOKEN}`,
                    data: { arguments: [`?client_secret=abc`], password: 'p' },
                },
            ],
        } as ErrorEvent);

        expect(event.breadcrumbs?.[0]).toEqual({
            category: 'console',
            message: 'fetch failed ***',
            data: { arguments: ['?client_secret=***'], password: '***' },
        });
    });
});

describe('Telegram bot tokens', () => {
    it('masks a token in a URL and keeps the URL readable', () => {
        const event = scrubSentryEvent({
            type: undefined,
            message: `POST ${BOT_URL} failed`,
            breadcrumbs: [
                { category: 'http', data: { url: BOT_URL, status_code: 500 } },
            ],
        } as ErrorEvent);

        expect(event.message).toBe(`POST ${MASKED_URL} failed`);
        expect(event.breadcrumbs?.[0].data).toEqual({
            url: MASKED_URL,
            status_code: 500,
        });
    });

    it('masks a URL-encoded colon and loose text', () => {
        const event = scrubSentryEvent({
            type: undefined,
            message: `bot123456789%3AAAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw0 and ${BOT_TOKEN}`,
        } as ErrorEvent);

        expect(event.message).toBe('bot*** and ***');
    });

    it('masks a secret half of 40 or more characters whole', () => {
        const event = scrubSentryEvent({
            type: undefined,
            message: `bot12345:${'a'.repeat(45)}/x`,
        } as ErrorEvent);

        expect(event.message).toBe('bot***/x');
    });

    it('leaves times, id pairs and host:port alone', () => {
        const text =
            'at 12:30:45 id:123456789 localhost:3000 key:abcdefghijklmnopqrstuvwxyzabcdefghi 12345:short';
        const event = scrubSentryEvent({
            type: undefined,
            message: text,
        } as ErrorEvent);

        expect(event.message).toBe(text);
    });
});

describe('scrubSentryTransaction', () => {
    const transaction = (): Event =>
        ({
            type: 'transaction',
            transaction: `POST /bot${BOT_TOKEN}/sendMessage`,
            contexts: {
                trace: {
                    trace_id: 't',
                    span_id: 's',
                    data: { 'url.full': BOT_URL, 'http.url': BOT_URL },
                },
            },
            breadcrumbs: [
                { category: 'http', message: BOT_URL, data: { url: BOT_URL } },
            ],
            spans: [
                {
                    span_id: 'a',
                    trace_id: 't',
                    start_timestamp: 1,
                    description: `POST ${BOT_URL}`,
                    data: {
                        url: BOT_URL,
                        'http.url': BOT_URL,
                        'url.full': BOT_URL,
                        'http.response.status_code': 500,
                        authorization: 'Bearer abc',
                    },
                },
            ],
        }) as Event;

    it('masks the name, trace context, breadcrumbs and every span', () => {
        const event = scrubSentryTransaction(transaction());

        expect(event.transaction).toBe('POST /bot***/sendMessage');
        expect(event.contexts?.trace?.data).toEqual({
            'url.full': MASKED_URL,
            'http.url': MASKED_URL,
        });
        expect(event.breadcrumbs?.[0]).toEqual({
            category: 'http',
            message: MASKED_URL,
            data: { url: MASKED_URL },
        });
        expect(event.spans?.[0].description).toBe(`POST ${MASKED_URL}`);
        expect(event.spans?.[0].data).toEqual({
            url: MASKED_URL,
            'http.url': MASKED_URL,
            'url.full': MASKED_URL,
            'http.response.status_code': 500,
            authorization: '***',
        });
        expect(JSON.stringify(event)).not.toContain('AAHdqTcvCH');
    });

    it('handles a transaction without spans or contexts', () => {
        const event = scrubSentryTransaction({
            type: 'transaction',
        } as Event);

        expect(event).toEqual({ type: 'transaction' });
    });
});
