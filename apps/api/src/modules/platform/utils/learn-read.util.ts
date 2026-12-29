import type { PlatformWebhookEvent } from '../interfaces/platform-adapter.interface';
import type { ILearnChatLine } from '../interfaces/learn-read.interface';

const DAYS: [string, string][] = [
    ['mon', 'T2'],
    ['tue', 'T3'],
    ['wed', 'T4'],
    ['thu', 'T5'],
    ['fri', 'T6'],
    ['sat', 'T7'],
    ['sun', 'CN'],
];

/** "Label: value", or nothing when the value is empty. */
export function profileLine(
    label: string,
    value: string | string[] | null | undefined
): string[] {
    const text = (Array.isArray(value) ? value.join(', ') : (value ?? ''))
        .replace(/\s+/g, ' ')
        .trim();
    return text ? [`${label}: ${text}`] : [];
}

/** A Facebook Page's `hours` ({ mon_1_open: "08:00", mon_1_close: "21:00" }) as one line. */
export function metaHoursText(
    hours: Record<string, string> | null | undefined
): string {
    if (!hours) return '';
    return DAYS.flatMap(([key, label]) => {
        const spans: string[] = [];
        for (let i = 1; hours[`${key}_${i}_open`]; i++) {
            spans.push(
                `${hours[`${key}_${i}_open`]}-${hours[`${key}_${i}_close`] ?? ''}`
            );
        }
        return spans.length ? [`${label} ${spans.join(', ')}`] : [];
    }).join('; ');
}

/** Replayed history events as chat lines: echoes are the shop's, the rest the customer's. */
export function chatLinesFromEvents(
    events: PlatformWebhookEvent[]
): ILearnChatLine[] {
    return events.flatMap(e =>
        e.text?.trim() && e.externalMessageId
            ? [
                  {
                      id: e.externalMessageId,
                      fromShop: e.kind === 'echo',
                      text: e.text.trim(),
                      at: e.timestamp,
                  },
              ]
            : []
    );
}
