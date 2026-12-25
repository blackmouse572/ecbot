import { ENUM_MARKETING_PROFILE_GAP as G } from 'src/modules/marketing/enums/marketing-profile.enum';
import {
    draftPrompt,
    pageText,
    parseDraft,
} from 'src/modules/marketing/utils/marketing-profile-draft.util';

describe('marketing profile draft util', () => {
    describe('pageText', () => {
        it('keeps the words a visitor reads and drops scripts, styles and tags', () => {
            const html = `<html><head><title>Gốm Lumi</title><style>p{color:red}</style>
                <script>track()</script></head><body><nav>Trang chủ</nav>
                <h1>Gốm làm tay</h1><p>Giao trong ngày &amp; gói quà</p></body></html>`;

            expect(pageText(html, 200)).toBe(
                'Gốm Lumi Trang chủ Gốm làm tay Giao trong ngày & gói quà'
            );
        });

        it('cuts a long page', () => {
            expect(pageText(`<p>${'a '.repeat(500)}</p>`, 20)).toHaveLength(20);
        });
    });

    describe('parseDraft', () => {
        it('reads each part and keeps only what fits', () => {
            const answer = `Đây là hồ sơ:
            {"messages": ["Gốm làm tay — mỗi món một kiểu", "", "Giao trong ngày", "Gói quà miễn phí", "thừa"],
             "pillars": [{"name": "Sản phẩm", "target": 50}, {"name": "Mẹo dùng", "target": 30}, {"name": "Khách", "target": 20}],
             "use": ["xinh", "làm tay"], "avoid": ["rẻ nhất"],
             "competitors": [{"url": "https://may.vn", "name": "Shop Mây", "promise": "Rẻ nhất",
                 "gaps": [{"label": "WIN", "text": "Mây giao 3 ngày"}, {"label": "BAD", "text": "x"}]}]}`;

            expect(parseDraft(answer, ['https://may.vn'])).toEqual({
                messages: [
                    'Gốm làm tay, mỗi món một kiểu',
                    'Giao trong ngày',
                    'Gói quà miễn phí',
                ],
                pillars: [
                    { name: 'Sản phẩm', target: 50 },
                    { name: 'Mẹo dùng', target: 30 },
                    { name: 'Khách', target: 20 },
                ],
                use: ['xinh', 'làm tay'],
                avoid: ['rẻ nhất'],
                competitors: [
                    {
                        url: 'https://may.vn',
                        name: 'Shop Mây',
                        promise: 'Rẻ nhất',
                        audience: null,
                        price: null,
                        delivery: null,
                        gaps: [{ label: G.WIN, text: 'Mây giao 3 ngày' }],
                    },
                ],
            });
        });

        it('drops pillars that do not add up to 100 and competitors nobody asked about', () => {
            const answer = `{"messages": [], "pillars": [{"name": "A", "target": 70}],
                "competitors": [{"url": "https://khac.vn", "name": "Khác"}]}`;

            expect(parseDraft(answer, ['https://may.vn'])).toMatchObject({
                pillars: [],
                competitors: [],
            });
        });

        it('gives nothing back for an answer that is not JSON', () => {
            expect(parseDraft('xin lỗi', [])).toBeNull();
        });
    });

    describe('draftPrompt', () => {
        it('puts the shop material in the state and says what each part needs', () => {
            const { instructions, state } = draftPrompt({
                shopName: 'Gốm Lumi',
                website: { url: 'https://lumi.vn', text: 'Gốm làm tay' },
                knowledge: ['Bảng giá: cốc 120k'],
                questions: ['Có giao Hà Nội không?'],
                offers: ['Giảm 10% cho khách cũ'],
                posts: ['Bộ cốc mới về'],
                competitors: [{ url: 'https://may.vn', text: 'Rẻ nhất' }],
            });

            expect(instructions).toContain('JSON');
            expect(instructions).toContain('100');
            expect(state).toContain('Gốm Lumi');
            expect(state).toContain('https://lumi.vn');
            expect(state).toContain('Bảng giá: cốc 120k');
            expect(state).toContain('Có giao Hà Nội không?');
            expect(state).toContain('https://may.vn');
        });
    });
});
