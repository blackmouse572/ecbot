import type { ErrorEvent } from '@sentry/nestjs';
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
    if (event.message) event.message = maskText(event.message);
    if (event.request?.url) event.request.url = maskText(event.request.url);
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
    return event;
}

function scrub(value: unknown): unknown {
    return maskKeys(value, SECRET_KEY, { maskLeafText: true });
}
