import {
    ENUM_MARKETING_PROFILE_GAP as GAP,
    ENUM_MARKETING_PROFILE_SOURCE as SRC,
} from 'src/modules/marketing/enums/marketing-profile.enum';
import { IMarketingProfile } from 'src/modules/marketing/interfaces/marketing-profile.interface';
import {
    marketingProfilePrompt,
    upcomingOccasions,
} from 'src/modules/marketing/utils/marketing-profile.util';

const EMPTY: IMarketingProfile = {
    messages: [],
    pillars: [],
    voice: null,
    facts: null,
    competitors: [],
    shopDates: [],
};

describe('marketingProfilePrompt', () => {
    it('is empty for an empty profile', () => {
        expect(marketingProfilePrompt(EMPTY)).toBe('');
    });

    it('writes every filled part, and leaves out what the AI only guessed', () => {
        const text = marketingProfilePrompt({
            messages: [
                { text: 'Bánh nướng mỗi sáng', source: SRC.USER },
                { text: 'Giao trong 30 phút', source: SRC.AI },
            ],
            pillars: [{ name: 'Món mới', target: 40, source: SRC.DATA }],
            voice: {
                personality: ['warm'],
                formality: 'casual',
                addressSelf: 'em',
                addressCustomer: 'anh chị',
                emoji: false,
                use: ['nóng hổi'],
                avoid: ['quý khách'],
                right: 'Bánh mới ra lò nè anh chị ơi',
                wrong: 'Kính mời quý khách thưởng thức',
                samples: ['Sáng nay lò bánh thơm lừng'],
            },
            facts: {
                hotline: '0905 123 456',
                link: null,
                address: null,
                neverMention: 'giá shop khác',
            },
            competitors: [
                {
                    name: 'Tiệm Mộc',
                    url: null,
                    promise: null,
                    audience: null,
                    price: null,
                    delivery: null,
                    readAt: null,
                    gaps: [
                        { label: GAP.WIN, text: 'Nướng tại chỗ mỗi sáng' },
                        { label: GAP.SKIP, text: 'Bán cà phê' },
                    ],
                    source: SRC.USER,
                },
                {
                    name: 'Shop đoán',
                    url: null,
                    promise: null,
                    audience: null,
                    price: null,
                    delivery: null,
                    readAt: null,
                    gaps: [{ label: GAP.WIN, text: 'Giao nhanh hơn' }],
                    source: SRC.AI,
                },
            ],
            shopDates: [],
        });

        expect(text).toContain('- Bánh nướng mỗi sáng');
        expect(text).not.toContain('Giao trong 30 phút');
        expect(text).toContain('- Món mới: 40%');
        expect(text).toContain('xưng "em", gọi khách là "anh chị"');
        expect(text).toContain('không dùng emoji');
        expect(text).toContain('Tuyệt đối không dùng các từ: quý khách.');
        expect(text).toContain('Sai giọng (đừng viết thế này)');
        expect(text).toContain('Hotline: 0905 123 456');
        expect(text).toContain('Không được nhắc đến: giá shop khác.');
        expect(text).toContain('- Nướng tại chỗ mỗi sáng');
        expect(text).not.toContain('Bán cà phê');
        expect(text).not.toContain('Giao nhanh hơn');
        expect(text).not.toContain('Tiệm Mộc');
        expect(text).not.toContain('—');
    });
});

describe('upcomingOccasions', () => {
    const now = new Date('2026-12-20T03:00:00Z');

    it('lists holidays and shop dates in the window, soonest first', () => {
        expect(
            upcomingOccasions(
                now,
                'Asia/Ho_Chi_Minh',
                [
                    { name: 'Sinh nhật quán', month: 1, day: 12, year: null },
                    {
                        name: 'Khai trương cơ sở 2',
                        month: 12,
                        day: 28,
                        year: 2027,
                    },
                ],
                30
            )
        ).toEqual([
            { date: '2026-12-24', name: 'Giáng sinh', shop: false },
            { date: '2027-01-01', name: 'Tết Dương lịch', shop: false },
            { date: '2027-01-12', name: 'Sinh nhật quán', shop: true },
        ]);
    });

    it('skips a shop date that does not exist that year', () => {
        expect(
            upcomingOccasions(
                new Date('2027-02-20T03:00:00Z'),
                'Asia/Ho_Chi_Minh',
                [{ name: 'Ngày nhuận', month: 2, day: 29, year: null }],
                30
            ).filter(o => o.shop)
        ).toEqual([]);
    });
});
