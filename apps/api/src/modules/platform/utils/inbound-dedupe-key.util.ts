import { PlatformWebhookEvent } from '../interfaces/platform-adapter.interface';

/** The key an inbound event is deduped on: its own dedupe key, else its id. */
export function inboundDedupeKey(
    event: Pick<PlatformWebhookEvent, 'dedupeKey' | 'externalMessageId'>
): string | undefined {
    return event.dedupeKey ?? event.externalMessageId;
}
