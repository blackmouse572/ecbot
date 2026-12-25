import { BadRequestException } from '@nestjs/common';
import {
    CUSTOMER_ARRIVAL_PAID_MEDIUMS,
    CUSTOMER_ARRIVAL_REFERRERS,
} from '../constants/customer-arrival.constant';
import { ENUM_CUSTOMER_ARRIVAL_KIND } from '../enums/customer-arrival.enum';
import {
    ICustomerArrivalDetail,
    ICustomerArrivalListFilter,
    ICustomerArrivalSignal,
    ICustomerArrivalVisit,
} from '../interfaces/customer-arrival.interface';

/** Who sent a website visitor: a known site's name ("google"), the
 *  referring host, or "direct" when nothing did. */
export function referrerName(host: string | undefined): string {
    const name = host
        ?.trim()
        .toLowerCase()
        .replace(/^www\./, '');
    if (!name) return 'direct';
    const known = CUSTOMER_ARRIVAL_REFERRERS.find(([pattern]) =>
        pattern.test(name)
    );
    return known ? known[1] : name;
}

/**
 * A widget chat's arrival from the visitor's first page: grouped by UTM
 * campaign when there is one, else by the site that sent them and the page.
 * Undefined when the loader sent nothing (an old cached widget.js).
 */
export function websiteArrival(
    visit: ICustomerArrivalVisit | undefined
): ICustomerArrivalSignal | undefined {
    if (!visit?.host && !visit?.page) return undefined;
    const host = visit.host?.toLowerCase();
    const page = visit.page || '/';
    const referrer = referrerName(visit.referrer);
    const utmSource = visit.utmSource?.toLowerCase();
    const from =
        referrer === 'direct' && utmSource ? referrerName(utmSource) : referrer;
    const medium = visit.utmMedium?.toLowerCase();
    const campaign = visit.utmCampaign;

    const detail: ICustomerArrivalDetail = compact({
        host,
        page,
        from,
        paid:
            !!visit.click ||
            (!!medium && CUSTOMER_ARRIVAL_PAID_MEDIUMS.has(medium)) ||
            undefined,
        utmSource: visit.utmSource,
        utmMedium: visit.utmMedium,
        utmCampaign: campaign,
    });
    return {
        kind: ENUM_CUSTOMER_ARRIVAL_KIND.WEBSITE,
        key: campaign
            ? `utm:${campaign.toLowerCase()}`
            : `${from}:${host ?? ''}${page}`,
        label: campaign ?? `${host ?? ''}${page}`,
        detail,
    };
}

/**
 * The line the bot reads before the customer's message, so "giá sao shop"
 * after tapping an ad gets the price of that ad's product. Nothing for a
 * story (the message already shows it) or a chat with no signal.
 */
export function arrivalBotNote(arrival: {
    kind: ENUM_CUSTOMER_ARRIVAL_KIND;
    label?: string | null;
    detail?: ICustomerArrivalDetail;
}): string {
    const label = arrival.label?.trim();
    const detail = arrival.detail ?? {};
    switch (arrival.kind) {
        case ENUM_CUSTOMER_ARRIVAL_KIND.AD:
            return label
                ? `[The customer opened this chat from your ad "${label}"]`
                : '[The customer opened this chat from one of your ads]';
        case ENUM_CUSTOMER_ARRIVAL_KIND.WEBSITE: {
            const page = `${detail.host ?? ''}${detail.page ?? ''}`;
            const from =
                detail.from && detail.from !== 'direct'
                    ? `, after coming from ${detail.from}`
                    : '';
            return page
                ? `[The customer is chatting on your website page ${page}${from}]`
                : '';
        }
        case ENUM_CUSTOMER_ARRIVAL_KIND.POST:
            return label
                ? `[The customer came from your post: "${label}"]`
                : '';
        case ENUM_CUSTOMER_ARRIVAL_KIND.LINK:
            return label
                ? `[The customer opened this chat from a link with the code "${label}"]`
                : '';
        default:
            return '';
    }
}

/** The object without its undefined and empty values. */
export function compact<T extends object>(value: T): T {
    // SAFETY: only keys of `value` are kept, so the result is a subset of T.
    return Object.fromEntries(
        Object.entries(value).filter(([, v]) => v !== undefined && v !== '')
    ) as T;
}

/** A visitor-sent host name, lowercased, or undefined when it is not one. */
export function visitHost(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    const host = value.trim().toLowerCase();

    return /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(host) && host.length <= 253
        ? host
        : undefined;
}

/** A visitor-sent page path: starts with "/", no query or hash, 500 at most. */
export function visitPage(value: unknown): string | undefined {
    if (typeof value !== 'string' || !value.startsWith('/')) return undefined;
    const path = value.split(/[?#]/)[0].replace(/[\s"'<>`\\]/g, '');

    return path.slice(0, 500);
}

/** A visitor-sent UTM value as plain text: no control or markup characters,
 *  100 at most. */
export function visitText(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    const text = value
        .replace(/[\p{Cc}"'<>`[\]{}\\]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 100);

    return text || undefined;
}

/**
 * The customers list's `arrival` (kinds) and `arrivalSource` ("KIND:key", one
 * row of Khách đến từ) query fragments as an arrival filter. The key keeps any
 * colon after the kind.
 */
export function customerArrivalListFilterFromQuery(
    arrival?: Record<string, any>,
    arrivalSource?: Record<string, any>
): ICustomerArrivalListFilter {
    const kinds: ENUM_CUSTOMER_ARRIVAL_KIND[] | undefined =
        arrival?.arrival?.$in;
    const value: unknown = arrivalSource?.arrivalSource;
    if (value === undefined) return { kinds, source: undefined };

    // A repeated param comes as an array: not a source.
    const text = typeof value === 'string' ? value : '';
    const at = text.indexOf(':');
    const kind = at > 0 ? text.slice(0, at) : '';
    const key = at > 0 ? text.slice(at + 1) : '';
    if (
        !key ||
        !Object.values<string>(ENUM_CUSTOMER_ARRIVAL_KIND).includes(kind)
    ) {
        throw new BadRequestException({
            statusCode: 400,
            message: 'request.validation',
        });
    }
    return {
        kinds,
        source: { kind: kind as ENUM_CUSTOMER_ARRIVAL_KIND, key },
    };
}
