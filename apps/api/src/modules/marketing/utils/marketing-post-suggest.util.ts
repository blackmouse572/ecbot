import { DateTime } from 'luxon';
import {
    MARKETING_POST_MAX_TEXT_LENGTH,
    MARKETING_POST_SUGGEST_LEAD_MS,
    MARKETING_POST_SUGGEST_LOOKAHEAD_DAYS,
    MARKETING_POST_SUGGEST_REASON_MAX,
    MARKETING_SHOPPING_DAYS,
} from '../constants/marketing-post.constant';
import { ENUM_MARKETING_POST_SUGGEST_SOURCE as SRC } from '../enums/marketing-post.enum';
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

/** Vietnamese shopping days coming up soon, as "d/M (name)", for the prompt. */
export function upcomingShoppingDays(now: Date, timeZone: string): string[] {
    const today = DateTime.fromJSDate(now, { zone: timeZone }).startOf('day');
    const until = today.plus({ days: MARKETING_POST_SUGGEST_LOOKAHEAD_DAYS });

    return MARKETING_SHOPPING_DAYS.flatMap(({ month, day, year, name }) =>
        (year ? [year] : [today.year, today.year + 1])
            .map(y =>
                DateTime.fromObject({ year: y, month, day }, { zone: timeZone })
            )
            .filter(date => date >= today && date <= until)
            .map(date => `${date.day}/${date.month} (${name})`)
    );
}

/**
 * Reads the model's answer: a JSON list of `{reason, text}`, maybe in a code
 * fence. Drops empty entries and em dashes, keeps at most `count`, and cuts a
 * text over `maxText` at a word, so every chosen channel can take it.
 */
export function parseSuggestions(
    answer: string,
    count: number,
    maxText: number = MARKETING_POST_MAX_TEXT_LENGTH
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
            return text ? [{ reason, text }] : [];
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
        'Mỗi bài 2 đến 4 câu tiếng Việt tự nhiên, thân thiện, có lời mời nhắn tin hoặc ghé shop. Không dùng dấu gạch ngang dài, không hashtag dồn cục.',
        `Mỗi bài không quá ${maxText} ký tự.`,
        'Chỉ nói điều có trong tư liệu: không bịa giá, ưu đãi hay công dụng.',
        avoid ? `Không được nhắc đến: ${avoid}.` : '',
        'Trả về một mảng JSON, không gì khác: [{"reason": "vì sao nên đăng bài này, một câu ngắn cho chủ shop", "text": "nội dung bài"}].',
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
