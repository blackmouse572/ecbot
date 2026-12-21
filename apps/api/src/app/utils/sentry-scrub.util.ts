import type { ErrorEvent, Event } from '@sentry/nestjs';
import { maskKeys, maskText } from './mask.util';

// Keys whose values are credentials. Narrower than provider-failure's
// SECRET_KEY: `code` and `status` stay, they group provider failures.
const SECRET_KEY = /token|secret|password|authorization|api[-_]?key|cookie/i;

/**
 * Last line of defence before an event leaves the process: masks credentials
 * that a raw `Sentry.capture*` call, or a console breadcrumb recorded before
 * it, may carry in its message, exception text, extra data, contexts or
 * breadcrumbs. Provider errors should still go through
 * `captureProviderFailure`, which keeps only what is safe in the first place.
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
    if (event.transaction) event.transaction = maskText(event.transaction);
    for (const span of event.spans ?? []) {
        if (span.description) span.description = maskText(span.description);
        if (span.data) span.data = scrub(span.data) as typeof span.data;
    }

    return event;
}

function scrubCommon(event: Event): void {
    if (event.message) event.message = maskText(event.message);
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
}

function scrub(value: unknown): unknown {
    return maskKeys(value, SECRET_KEY, { maskLeafText: true });
}
