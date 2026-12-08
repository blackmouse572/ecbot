import type { OpeningHours } from '@repo/agent-blueprint';
import { DateTime } from 'luxon';
import {
    ABANDONED_INTENT_DEFAULT_HOUR,
    ABANDONED_INTENT_MIN_AFTER_CUSTOMER_MINUTES,
    ABANDONED_INTENT_MIN_LEAD_MINUTES,
    ABANDONED_INTENT_QUIET_FROM_HOUR,
    ABANDONED_INTENT_QUIET_UNTIL_HOUR,
    ABANDONED_INTENT_SLOT_MINUTES,
    ABANDONED_INTENT_WINDOW_MARGIN_HOURS,
    ABANDONED_INTENT_WINDOW_MAX_HOURS,
} from '../constants/followup.constant';

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const MINUTE_MS = 60_000;

export interface IPickNudgeTimeInput {
    now: Date;
    lastInboundAt: Date;
    /** The customer's timezone: the hour they named is on their clock. */
    zone: string;
    /** The agent's timezone: opening hours are on the shop's clock. */
    agentZone: string;
    /** The channel's free message window; null means no limit. */
    windowHours: number | null;
    /** The hour the customer named ("tối em xem lại": 20). */
    preferredHour: number | null;
    /** The hour the customer usually writes. */
    usualHour: number | null;
    openingHours?: OpeningHours;
}

/**
 * When the bot nudges a customer who asked the price and went quiet: the
 * hour they named, else the hour they usually write, else 20:00, moved to
 * the nearest time the shop is open (08:00-21:00 when it set no hours) and
 * still inside the channel's free window. Null when no such time exists.
 */
export function pickNudgeTime(input: IPickNudgeTimeInput): Date | null {
    const last = input.lastInboundAt.getTime();
    const earliest = Math.max(
        input.now.getTime() + ABANDONED_INTENT_MIN_LEAD_MINUTES * MINUTE_MS,
        last + ABANDONED_INTENT_MIN_AFTER_CUSTOMER_MINUTES * MINUTE_MS
    );
    const windowHours = Math.min(
        input.windowHours ?? ABANDONED_INTENT_WINDOW_MAX_HOURS,
        ABANDONED_INTENT_WINDOW_MAX_HOURS
    );
    const latest =
        last + (windowHours - ABANDONED_INTENT_WINDOW_MARGIN_HOURS) * 3_600_000;

    const target = nextHourAfter(
        input.lastInboundAt,
        input.preferredHour ?? input.usualHour ?? ABANDONED_INTENT_DEFAULT_HOUR,
        input.zone
    );

    const slot = ABANDONED_INTENT_SLOT_MINUTES * MINUTE_MS;
    let best: number | null = null;
    for (let t = Math.ceil(earliest / slot) * slot; t <= latest; t += slot) {
        if (!isAllowed(t, input)) continue;
        if (best === null || Math.abs(t - target) < Math.abs(best - target)) {
            best = t;
        }
    }
    return best === null ? null : new Date(best);
}

/** The first `hour` o'clock after `from`, on the given clock. */
function nextHourAfter(from: Date, hour: number, zone: string): number {
    const start = DateTime.fromJSDate(from, { zone });
    let candidate = start.set({ hour, minute: 0, second: 0, millisecond: 0 });
    if (candidate <= start) candidate = candidate.plus({ days: 1 });
    return candidate.toMillis();
}

function isAllowed(t: number, input: IPickNudgeTimeInput): boolean {
    if (hasOpeningHours(input.openingHours)) {
        const local = DateTime.fromMillis(t, { zone: input.agentZone });
        const day = WEEKDAYS[local.weekday - 1];
        const hhmm = local.toFormat('HH:mm');
        return (input.openingHours[day] ?? []).some(
            r => r.open <= hhmm && hhmm < r.close
        );
    }
    const hour = DateTime.fromMillis(t, { zone: input.zone }).hour;
    return (
        hour >= ABANDONED_INTENT_QUIET_UNTIL_HOUR &&
        hour < ABANDONED_INTENT_QUIET_FROM_HOUR
    );
}

function hasOpeningHours(
    hours: OpeningHours | undefined
): hours is OpeningHours {
    return !!hours && WEEKDAYS.some(d => (hours[d]?.length ?? 0) > 0);
}
