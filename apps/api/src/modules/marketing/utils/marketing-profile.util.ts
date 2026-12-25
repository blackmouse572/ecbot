import { DateTime } from 'luxon';
import { MARKETING_SHOPPING_DAYS } from '../constants/marketing-post.constant';
import {
    ENUM_MARKETING_PROFILE_GAP,
    ENUM_MARKETING_PROFILE_SOURCE,
} from '../enums/marketing-profile.enum';
import {
    IMarketingOccasion,
    IMarketingProfile,
    IMarketingProfileShopDate,
} from '../interfaces/marketing-profile.interface';

const FORMALITY: Record<string, string> = {
    casual: 'thân mật, như nói với khách quen',
    balanced: 'thân thiện nhưng lịch sự',
    formal: 'trang trọng, lịch sự',
};

const PERSONALITY: Record<string, string> = {
    warm: 'ấm áp',
    expert: 'am hiểu, chính xác',
    playful: 'vui tươi',
    premium: 'sang trọng',
    energetic: 'năng động',
    calm: 'điềm tĩnh',
};

const list = (items: string[]) => items.map(i => `- ${i}`).join('\n');

/**
 * The content profile as one Vietnamese block every marketing writer adds to
 * its instructions. Empty parts are left out; an empty profile gives ''.
 * AI-guessed lines the shop never kept are left out too: the writers only
 * follow what the shop stands behind.
 */
export function marketingProfilePrompt(profile: IMarketingProfile): string {
    const kept = <T extends { source: ENUM_MARKETING_PROFILE_SOURCE }>(
        items: T[]
    ) => items.filter(i => i.source !== ENUM_MARKETING_PROFILE_SOURCE.AI);
    const parts: string[] = [];

    const messages = kept(profile.messages);
    if (messages.length) {
        parts.push(
            'Thông điệp chính của shop (mỗi bài nên gợi lại một ý):\n' +
                list(messages.map(m => m.text))
        );
    }
    const pillars = kept(profile.pillars);
    if (pillars.length) {
        parts.push(
            'Trụ cột nội dung và tỉ lệ mong muốn:\n' +
                list(pillars.map(p => `${p.name}: ${p.target}%`))
        );
    }

    const voice = profile.voice;
    if (voice) {
        const how = [
            voice.addressSelf && voice.addressCustomer
                ? `xưng "${voice.addressSelf}", gọi khách là "${voice.addressCustomer}"`
                : '',
            voice.formality ? FORMALITY[voice.formality] : '',
            voice.personality.map(p => PERSONALITY[p] ?? p).join(', '),
            voice.emoji ? 'có thể dùng emoji vừa phải' : 'không dùng emoji',
        ].filter(Boolean);
        parts.push(`Giọng thương hiệu: ${how.join('; ')}.`);
        if (voice.use.length) {
            parts.push(`Từ ngữ nên dùng: ${voice.use.join(', ')}.`);
        }
        if (voice.avoid.length) {
            parts.push(
                `Tuyệt đối không dùng các từ: ${voice.avoid.join(', ')}.`
            );
        }
        if (voice.right && voice.wrong) {
            parts.push(
                `Đúng giọng: "${voice.right}"\nSai giọng (đừng viết thế này): "${voice.wrong}"`
            );
        }
        if (voice.samples.length) {
            parts.push(
                'Bài mẫu shop thích (học giọng, không chép nội dung):\n' +
                    list(voice.samples)
            );
        }
    }

    const facts = profile.facts;
    if (facts) {
        const fixed = [
            facts.hotline ? `Hotline: ${facts.hotline}` : '',
            facts.link ? `Link đặt hàng: ${facts.link}` : '',
            facts.address ? `Địa chỉ: ${facts.address}` : '',
        ].filter(Boolean);
        if (fixed.length) {
            parts.push(
                'Thông tin cố định (chép đúng từng chữ khi cần, không tự đặt ra thông tin khác):\n' +
                    list(fixed)
            );
        }
        if (facts.neverMention) {
            parts.push(`Không được nhắc đến: ${facts.neverMention}.`);
        }
    }

    const wins = kept(profile.competitors).flatMap(c =>
        c.gaps
            .filter(g => g.label === ENUM_MARKETING_PROFILE_GAP.WIN)
            .map(g => g.text)
    );
    if (wins.length) {
        parts.push(
            'Điểm shop hơn đối thủ (nói về shop, không nêu tên đối thủ):\n' +
                list(wins)
        );
    }

    return parts.length ? `Hồ sơ nội dung của shop:\n${parts.join('\n')}` : '';
}

/** The shop's own date in a given year, or null when it is a one-off in another. */
function shopDateIn(
    date: IMarketingProfileShopDate,
    year: number,
    timeZone: string
): DateTime | null {
    if (date.year && date.year !== year) return null;
    const day = DateTime.fromObject(
        { year, month: date.month, day: date.day },
        { zone: timeZone }
    );
    return day.isValid ? day : null;
}

/**
 * Dịp sắp tới: public shopping days and the shop's own dates from today up
 * to `days` ahead, soonest first, without post counts.
 */
export function upcomingOccasions(
    now: Date,
    timeZone: string,
    shopDates: IMarketingProfileShopDate[],
    days: number
): Omit<IMarketingOccasion, 'posts'>[] {
    const today = DateTime.fromJSDate(now, { zone: timeZone }).startOf('day');
    const until = today.plus({ days });
    const years = [today.year, today.year + 1];

    const holidays = MARKETING_SHOPPING_DAYS.flatMap(
        ({ month, day, year, name }) =>
            (year ? [year] : years).map(y => ({
                date: DateTime.fromObject(
                    { year: y, month, day },
                    { zone: timeZone }
                ),
                name,
                shop: false,
            }))
    );
    const own = shopDates.flatMap(d =>
        years.flatMap(y => {
            const date = shopDateIn(d, y, timeZone);
            return date ? [{ date, name: d.name, shop: true }] : [];
        })
    );

    return [...holidays, ...own]
        .filter(o => o.date >= today && o.date <= until)
        .sort((a, b) => a.date.toMillis() - b.date.toMillis())
        .map(o => ({ date: o.date.toISODate(), name: o.name, shop: o.shop }));
}
