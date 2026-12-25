import { MARKETING_PROFILE_LIMIT } from '../constants/marketing-profile.constant';
import { ENUM_MARKETING_PROFILE_GAP } from '../enums/marketing-profile.enum';
import {
    IMarketingProfileDraftContext,
    IMarketingProfileDraftResult,
} from '../interfaces/marketing-profile.interface';

const ENTITIES: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    nbsp: ' ',
    '#39': "'",
};

/** The words a visitor reads on a web page, cut to `max` characters. */
export function pageText(html: string, max: number): string {
    return html
        .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, e: string) => ENTITIES[e])
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max);
}

const list = (title: string, items: string[]) =>
    items.length ? `${title}:\n${items.map(i => `- ${i}`).join('\n')}` : '';

/** One AI call that drafts the four parts of the profile from shop material. */
export function draftPrompt(ctx: IMarketingProfileDraftContext): {
    instructions: string;
    state: string;
} {
    const instructions = [
        `Bạn giúp shop "${ctx.shopName}" soạn hồ sơ nội dung: điều shop muốn khách nhớ, các trụ cột bài đăng, từ nên dùng và nên tránh, và đối thủ.`,
        'Chỉ dựa vào tư liệu bên dưới. Phần nào tư liệu không đủ thì để trống, không bịa giá, ưu đãi hay số liệu.',
        `messages: 2 hoặc ${MARKETING_PROFILE_LIMIT.messages} thông điệp, mỗi thông điệp một câu ngắn (dưới 15 chữ) nói một điều khách nên nhớ về shop. Mỗi câu một ý riêng, không viết lời chào hay lời cảm ơn.`,
        'pillars: 3 hoặc 4 trụ cột bài đăng, mỗi trụ cột một tên ngắn và target là phần trăm số bài, các target cộng lại đúng 100.',
        'use và avoid: từ hoặc cụm từ ngắn shop hay dùng và nên tránh khi viết.',
        'competitors: mỗi trang đối thủ trong tư liệu một mục, giữ đúng url; promise là điều họ hứa với khách, audience, price, delivery nếu trang có nói; gaps là điểm khác với shop, label WIN khi shop hơn, LEARN khi nên học họ, SKIP khi không cần theo.',
        'Viết tiếng Việt tự nhiên, không dùng dấu gạch ngang dài.',
        'Trả về một object JSON, không gì khác: {"messages": [""], "pillars": [{"name": "", "target": 0}], "use": [""], "avoid": [""], "competitors": [{"url": "", "name": "", "promise": "", "audience": "", "price": "", "delivery": "", "gaps": [{"label": "WIN", "text": ""}]}]}.',
    ].join('\n');

    const state = [
        `Shop: ${ctx.shopName}`,
        ctx.website
            ? `Trang web của shop (${ctx.website.url}):\n${ctx.website.text}`
            : '',
        list('Kho kiến thức của shop', ctx.knowledge),
        list('Câu khách hỏi 30 ngày qua', ctx.questions),
        list('Ưu đãi shop đã gửi khách', ctx.offers),
        list('Bài shop đã đăng', ctx.posts),
        ...ctx.competitors.map(c => `Trang đối thủ (${c.url}):\n${c.text}`),
    ]
        .filter(Boolean)
        .join('\n\n');
    return { instructions, state };
}

const str = (value: unknown, max: number): string =>
    (typeof value === 'string' ? value : '')
        .replace(/\s*[—–]\s*/g, ', ')
        .trim()
        .slice(0, max);

const strings = (value: unknown, count: number, max: number): string[] =>
    (Array.isArray(value) ? value : [])
        .map(v => str(v, max))
        .filter(Boolean)
        .slice(0, count);

const field = (item: unknown, key: string): unknown =>
    item && typeof item === 'object'
        ? (item as Record<string, unknown>)[key]
        : undefined;

const orNull = (value: unknown) =>
    str(value, MARKETING_PROFILE_LIMIT.line) || null;

/**
 * The draft as the AI wrote it, kept to the profile's limits. Pillars that
 * don't add up to 100 are dropped; so are competitors nobody pasted.
 */
export function parseDraft(
    answer: string,
    competitorUrls: string[]
): IMarketingProfileDraftResult | null {
    const start = answer.indexOf('{');
    const end = answer.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    let parsed: unknown;
    try {
        parsed = JSON.parse(answer.slice(start, end + 1));
    } catch {
        return null;
    }
    if (!parsed || typeof parsed !== 'object') return null;

    const L = MARKETING_PROFILE_LIMIT;
    const pillars = (
        Array.isArray(field(parsed, 'pillars'))
            ? (field(parsed, 'pillars') as unknown[])
            : []
    )
        .map(p => ({
            name: str(field(p, 'name'), L.name),
            target: Math.round(Number(field(p, 'target')) || 0),
        }))
        .filter(p => p.name && p.target > 0)
        .slice(0, L.pillars);
    const total = pillars.reduce((sum, p) => sum + p.target, 0);
    const labels = Object.values(ENUM_MARKETING_PROFILE_GAP) as string[];

    return {
        messages: strings(field(parsed, 'messages'), L.messages, L.line),
        pillars: total === 100 ? pillars : [],
        use: strings(field(parsed, 'use'), L.words, L.word),
        avoid: strings(field(parsed, 'avoid'), L.words, L.word),
        competitors: (Array.isArray(field(parsed, 'competitors'))
            ? (field(parsed, 'competitors') as unknown[])
            : []
        )
            .map(c => ({
                url: str(field(c, 'url'), L.url),
                name: str(field(c, 'name'), L.name),
                promise: orNull(field(c, 'promise')),
                audience: orNull(field(c, 'audience')),
                price: orNull(field(c, 'price')),
                delivery: orNull(field(c, 'delivery')),
                gaps: (Array.isArray(field(c, 'gaps'))
                    ? (field(c, 'gaps') as unknown[])
                    : []
                )
                    .map(g => ({
                        label: str(
                            field(g, 'label'),
                            10
                        ) as ENUM_MARKETING_PROFILE_GAP,
                        text: str(field(g, 'text'), L.line),
                    }))
                    .filter(g => labels.includes(g.label) && g.text)
                    .slice(0, L.gaps),
            }))
            .filter(c => c.name && competitorUrls.includes(c.url))
            .slice(0, L.competitors),
    };
}
