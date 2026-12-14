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
});
