import type { ErrorEvent, Event } from '@sentry/nestjs';
import { maskKeys, maskText } from './mask.util';

// Keys whose values are credentials. Narrower than provider-failure's
// SECRET_KEY: `code` and `status` stay, they group provider failures.
const SECRET_KEY = /token|secret|password|authorization|api[-_]?key|cookie/i;

// The only request headers kept. An allowlist, because any other may carry a
// credential under a name no pattern knows.
const SAFE_HEADERS = new Set([
    'host',
    'user-agent',
    'content-type',
    'content-length',
    'accept',
    'x-request-id',
]);

/**
 * Last line of defence before an event leaves the process: masks credentials
 * that a raw `Sentry.capture*` call, or a console breadcrumb recorded before
 * it, may carry in its message, exception text, extra data, contexts or
 * breadcrumbs, and what the SDK attaches from the incoming request. Provider
 * errors should still go through `captureProviderFailure`, which keeps only
 * what is safe in the first place.
 */
export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
    scrubCommon(event);

    return event;
}

/**
 * The same backstop for transactions, which carry the outgoing request URL
 * (a Telegram bot token sits in its path) in the name, the trace context, the
 * breadcrumbs and every span. With the default `traceLifecycle: 'static'`
 * spans only leave inside a transaction event, so this covers them.
 */
export function scrubSentryTransaction<T extends Event>(event: T): T {
    scrubCommon(event);
    for (const span of event.spans ?? []) {
        if (span.description) span.description = maskText(span.description);
        if (span.data) span.data = scrub(span.data) as typeof span.data;
    }

    return event;
}

function scrubCommon(event: Event): void {
    if (event.message) event.message = maskText(event.message);
    if (event.request?.url) event.request.url = maskText(event.request.url);
    if (event.transaction) event.transaction = maskText(event.transaction);
    for (const value of event.exception?.values ?? []) {
        if (value.value) value.value = maskText(value.value);
    }
    if (event.extra) event.extra = scrub(event.extra) as typeof event.extra;
    if (event.contexts) {
        event.contexts = scrub(event.contexts) as typeof event.contexts;
    }
    for (const crumb of event.breadcrumbs ?? []) {
        if (crumb.message) crumb.message = maskText(crumb.message);
        if (crumb.data) crumb.data = scrub(crumb.data) as typeof crumb.data;
    }
    if (event.request) scrubRequest(event.request);
}

/**
 * The body is dropped, not masked: it is one JSON string, where maskText would
 * miss `"password":"..."`.
 */
function scrubRequest(request: NonNullable<Event['request']>): void {
    delete request.data;
    delete request.cookies;

    if (request.headers) {
        request.headers = scrub(
            Object.fromEntries(
                Object.entries(request.headers).filter(([name]) =>
                    SAFE_HEADERS.has(name.toLowerCase())
                )
            )
        ) as typeof request.headers;
    }

    if (request.url) request.url = maskText(request.url);

    if (request.query_string) {
        // The SDK sends a string, but its type allows an object and pairs too.
        request.query_string = maskText(
            typeof request.query_string === 'string'
                ? request.query_string
                : new URLSearchParams(request.query_string).toString()
        );
    }
}

function scrub(value: unknown): unknown {
    return maskKeys(value, SECRET_KEY, { maskLeafText: true });
}
