import type { ErrorEvent } from '@sentry/nestjs';
import { scrubSentryEvent } from '../../src/app/utils/sentry-scrub.util';

const TOKEN = 'EAAB' + 'x'.repeat(60);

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

    it('masks the secret segment of a KakaoTalk skill URL', () => {
        const url =
            'https://api.example.com/api/v1/public/webhooks/kakao/key-1/Sk1llSecret32charsAbcdefghijklmn';
        const event = scrubSentryEvent({
            type: undefined,
            request: { url, method: 'POST' },
            message: `Inbound dropped at ${url}`,
        } as ErrorEvent);

        expect(event.request?.url).toBe(
            'https://api.example.com/api/v1/public/webhooks/kakao/key-1/***'
        );
        expect(event.message).toBe(
            'Inbound dropped at https://api.example.com/api/v1/public/webhooks/kakao/key-1/***'
        );
    });
});
