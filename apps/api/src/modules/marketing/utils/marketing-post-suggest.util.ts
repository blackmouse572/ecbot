import { DateTime } from 'luxon';
import {
    MARKETING_POST_MAX_TEXT_LENGTH,
    MARKETING_POST_SUGGEST_LEAD_MS,
    MARKETING_POST_SUGGEST_LOOKAHEAD_DAYS,
    MARKETING_POST_SUGGEST_REASON_MAX,
} from '../constants/marketing-post.constant';
import { ENUM_MARKETING_POST_SUGGEST_SOURCE as SRC } from '../enums/marketing-post.enum';
import { IMarketingProfileShopDate } from '../interfaces/marketing-profile.interface';
import { upcomingOccasions } from './marketing-profile.util';
import {
    IMarketingPostSuggestContext,
    IMarketingPostSuggestion,
    IMarketingPostSuggestSettings,
} from '../interfaces/marketing-post.interface';

/**
 * When this week's suggestions go out: the chosen days (1 Monday to 7 Sunday)
 * of the week holding `now`, at the chosen time in the shop's time zone.
 * Only slots at least an hour ahead, so the shop has time to approve them.
 */
export function suggestSlots(
    {
        perWeek,
        time,
        days,
    }: Pick<IMarketingPostSuggestSettings, 'perWeek' | 'time' | 'days'>,
    now: Date,
    timeZone: string
): Date[] {
    const [hour, minute] = time.split(':').map(Number);
    const monday = DateTime.fromJSDate(now, { zone: timeZone }).startOf('week');
    const earliest = now.getTime() + MARKETING_POST_SUGGEST_LEAD_MS;

    return [...new Set(days)]
        .sort((a, b) => a - b)
        .map(day =>
            monday
                .plus({ days: day - 1 })
                .set({ hour, minute })
                .toJSDate()
        )
        .filter(slot => slot.getTime() >= earliest)
        .slice(0, perWeek);
}

/**
 * Shopping days and the shop's own dates coming up soon, as "d/M (name)",
 * for the prompt.
 */
export function upcomingShoppingDays(
    now: Date,
    timeZone: string,
    shopDates: IMarketingProfileShopDate[] = []
): string[] {
    return upcomingOccasions(
        now,
        timeZone,
        shopDates,
        MARKETING_POST_SUGGEST_LOOKAHEAD_DAYS
    ).map(o => {
        const [, month, day] = o.date.split('-').map(Number);
        return `${day}/${month} (${o.name})`;
    });
}

/**
 * The pillar furthest under its target share of the last 30 days' posts,
 * so the week fills the gap. Null without pillars or when none is short.
 */
export function missingPillar(
    pillars: { name: string; target: number }[],
    posts: Record<string, number>
): string | null {
    const total = pillars.reduce((sum, p) => sum + (posts[p.name] ?? 0), 0);
    let best: { name: string; gap: number } | null = null;
    for (const p of pillars) {
        const share = total ? ((posts[p.name] ?? 0) / total) * 100 : 0;
        const gap = p.target - share;
        if (gap > 0 && (!best || gap > best.gap)) best = { name: p.name, gap };
    }
    return best?.name ?? null;
}

/**
 * Reads the model's answer: a JSON list of `{reason, text}`, maybe in a code
 * fence. Drops empty entries and em dashes, keeps at most `count`, and cuts a
 * text over `maxText` at a word, so every chosen channel can take it. A
 * `pillar` is kept only when it names one of the shop's `pillars`.
 */
export function parseSuggestions(
    answer: string,
    count: number,
    maxText: number = MARKETING_POST_MAX_TEXT_LENGTH,
    pillars: string[] = []
): IMarketingPostSuggestion[] {
    const start = answer.indexOf('[');
    const end = answer.lastIndexOf(']');
    if (start < 0 || end <= start) return [];

    let parsed: unknown;
    try {
        parsed = JSON.parse(answer.slice(start, end + 1));
    } catch {
        return [];
    }
    if (!Array.isArray(parsed)) return [];
    const list: unknown[] = parsed;

    const field = (item: unknown, key: string): unknown =>
        item && typeof item === 'object'
            ? (item as Record<string, unknown>)[key]
            : undefined;
    const clean = (value: unknown, max: number) => {
        const text = (typeof value === 'string' ? value : '')
            .replace(/\s*[—–]\s*/g, ', ')
            .trim();
        if (text.length <= max) return text;
        const cut = text.slice(0, max);
        const space = cut.lastIndexOf(' ');
        return (space > max / 2 ? cut.slice(0, space) : cut).trim();
    };

    return list
        .flatMap(item => {
            const text = clean(field(item, 'text'), maxText);
            const reason = clean(
                field(item, 'reason'),
                MARKETING_POST_SUGGEST_REASON_MAX
            );
            const named = field(item, 'pillar');
            const pillar =
                typeof named === 'string'
                    ? (pillars.find(
                          p => p.toLowerCase() === named.trim().toLowerCase()
                      ) ?? null)
                    : null;
            return text ? [{ reason, text, pillar }] : [];
        })
        .slice(0, count);
}

/**
 * The weekly Gợi ý prompt: the shop's material, only from the sources it
 * ticked, and a JSON list back. Vietnamese, plain and warm, no em dash.
 */
export function suggestPrompt(
    ctx: IMarketingPostSuggestContext,
    count: number,
    sources: SRC[],
    avoid: string | null,
    maxText: number = MARKETING_POST_MAX_TEXT_LENGTH
): { instructions: string; state: string } {
    const instructions = [
        `Bạn viết bài đăng mạng xã hội cho shop "${ctx.shopName}".`,
        `Viết đúng ${count} bài khác nhau, mỗi bài dựa trên một ý trong tư liệu bên dưới.`,
        ctx.occasion
            ? `Bài này viết cho dịp ${ctx.occasion}: nói rõ dịp này và vì sao khách nên ghé shop trước ngày đó.`
            : '',
        'Mỗi bài 2 đến 4 câu tiếng Việt tự nhiên, thân thiện, có lời mời nhắn tin hoặc ghé shop. Không dùng dấu gạch ngang dài, không hashtag dồn cục.',
        `Mỗi bài không quá ${maxText} ký tự.`,
        'Chỉ nói điều có trong tư liệu: không bịa giá, ưu đãi hay công dụng.',
        avoid ? `Không được nhắc đến: ${avoid}.` : '',
        ctx.profile,
        ctx.pillars.length
            ? `Mỗi bài thuộc đúng một trụ cột: ${ctx.pillars.join(', ')}.` +
              (ctx.missingPillar
                  ? ` Tuần này ưu tiên trụ cột "${ctx.missingPillar}", vì 30 ngày qua còn ít bài.`
                  : '')
            : '',
        ctx.pillars.length
            ? 'Trả về một mảng JSON, không gì khác: [{"reason": "vì sao nên đăng bài này, một câu ngắn cho chủ shop", "text": "nội dung bài", "pillar": "tên trụ cột"}].'
            : 'Trả về một mảng JSON, không gì khác: [{"reason": "vì sao nên đăng bài này, một câu ngắn cho chủ shop", "text": "nội dung bài"}].',
    ]
        .filter(Boolean)
        .join('\n');

    const parts: string[] = [];
    if (sources.includes(SRC.KNOWLEDGE) && ctx.knowledge.length) {
        parts.push(
            'Sản phẩm và ghi chú trong kho kiến thức:\n' +
                ctx.knowledge.map(k => `- ${k.title}: ${k.content}`).join('\n')
        );
    }
    if (sources.includes(SRC.OFFERS) && ctx.offers.length) {
        parts.push(
            'Ưu đãi shop đang gửi khách:\n' +
                ctx.offers.map(o => `- ${o.name}: ${o.text}`).join('\n')
        );
    }
    if (sources.includes(SRC.QUESTIONS) && ctx.questions.length) {
        parts.push(
            'Khách nhắn trong tuần (tìm câu hỏi lặp lại nhiều, ghi số lần vào reason):\n' +
                ctx.questions.map(q => `- ${q}`).join('\n')
        );
    }
    if (sources.includes(SRC.HOLIDAYS) && ctx.shoppingDays.length) {
        parts.push(
            'Ngày mua sắm sắp tới:\n' +
                ctx.shoppingDays.map(d => `- ${d}`).join('\n')
        );
    }
    return { instructions, state: parts.join('\n\n') };
}

/**
 * When a Dịp sắp tới post goes out: that day at Gợi ý's time, or the first
 * whole hour past the lead time when that has already passed (the date is
 * today). Null for a day that has passed or doesn't exist.
 */
export function occasionSlot(
    date: string,
    time: string,
    now: Date,
    timeZone: string
): Date | null {
    const day = DateTime.fromISO(date, { zone: timeZone });
    const today = DateTime.fromJSDate(now, { zone: timeZone }).startOf('day');
    if (!day.isValid || day < today) return null;

    const [hour, minute] = time.split(':').map(Number);
    const slot = day.set({ hour, minute });
    const lead = DateTime.fromMillis(
        now.getTime() + MARKETING_POST_SUGGEST_LEAD_MS,
        { zone: timeZone }
    );
    if (slot >= lead) return slot.toJSDate();
    const hourStart = lead.startOf('hour');
    return (
        hourStart < lead ? hourStart.plus({ hours: 1 }) : hourStart
    ).toJSDate();
}
