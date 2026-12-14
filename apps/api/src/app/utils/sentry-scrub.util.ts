import type { ErrorEvent } from '@sentry/nestjs';

// Keys whose string values are credentials. Narrower than provider-failure's
// SECRET_KEY: `code` and `status` stay, they group provider failures.
const SECRET_KEY = /token|secret|password|authorization|api[-_]?key|cookie/i;
// A token echoed inside a message (Meta's are 100+ characters).
const TOKEN_LIKE = /[A-Za-z0-9_-]{40,}/g;
const MAX_DEPTH = 6;

/**
 * Last line of defence before an event leaves the process: masks credentials
 * that a raw `Sentry.capture*` call may carry in its message, exception text,
 * extra data or contexts. Provider errors should still go through
 * `captureProviderFailure`, which keeps only what is safe in the first place.
 */
export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
    if (event.message) event.message = maskTokens(event.message);
    for (const value of event.exception?.values ?? []) {
        if (value.value) value.value = maskTokens(value.value);
    }
    if (event.extra) event.extra = maskKeys(event.extra) as typeof event.extra;
    if (event.contexts) {
        event.contexts = maskKeys(event.contexts) as typeof event.contexts;
    }
    return event;
}

function maskTokens(text: string): string {
    return text.replace(TOKEN_LIKE, '***');
}

function maskKeys(value: unknown, depth = 0): unknown {
    if (depth > MAX_DEPTH || value === null || typeof value !== 'object') {
        return typeof value === 'string' ? maskTokens(value) : value;
    }
    if (Array.isArray(value))
        return value.map(item => maskKeys(item, depth + 1));
    return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [
            key,
            SECRET_KEY.test(key) && typeof item === 'string'
                ? '***'
                : maskKeys(item, depth + 1),
        ])
    );
}
