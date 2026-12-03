import { ENUM_MARKETING_POST_SUGGEST_SOURCE } from 'src/modules/marketing/enums/marketing-post.enum';
import {
    parseSuggestions,
    suggestPrompt,
    suggestSlots,
    upcomingShoppingDays,
} from 'src/modules/marketing/utils/marketing-post-suggest.util';

const TZ = 'Asia/Ho_Chi_Minh';
const local = (iso: string) => new Date(`${iso}+07:00`);

describe('suggestSlots', () => {
    const settings = { perWeek: 3, time: '20:00', days: [2, 4, 6] };

    it('on Monday morning, places the posts on the chosen days of this week at the chosen time', () => {
        const slots = suggestSlots(settings, local('2026-12-07T07:00:00'), TZ);
        expect(slots).toEqual([
            local('2026-12-08T20:00:00'),
            local('2026-12-10T20:00:00'),
            local('2026-12-12T20:00:00'),
        ]);
    });

    it('turned on midweek, uses only the days still ahead', () => {
        const slots = suggestSlots(settings, local('2026-12-10T21:00:00'), TZ);
        expect(slots).toEqual([local('2026-12-12T20:00:00')]);
    });

    it('skips a slot less than an hour away, so the shop has time to approve it', () => {
        const slots = suggestSlots(settings, local('2026-12-08T19:30:00'), TZ);
        expect(slots[0]).toEqual(local('2026-12-10T20:00:00'));
    });

    it('never makes more posts than asked, and Sunday counts as day 7', () => {
        const slots = suggestSlots(
            { perWeek: 2, time: '09:15', days: [7, 1, 3] },
            local('2026-12-07T06:00:00'),
            TZ
        );
        expect(slots).toEqual([
            local('2026-12-07T09:15:00'),
            local('2026-12-09T09:15:00'),
        ]);
    });
});

describe('upcomingShoppingDays', () => {
    it('names the shopping days in the next two weeks', () => {
        expect(upcomingShoppingDays(local('2026-12-07T07:00:00'), TZ)).toEqual([
            '12/12 (sale 12/12)',
        ]);
        expect(upcomingShoppingDays(local('2027-01-25T07:00:00'), TZ)).toEqual([
            '6/2 (Tết Nguyên đán)',
        ]);
    });
});

describe('parseSuggestions', () => {
    it('reads the JSON list, even inside a code fence, and cleans the text', () => {
        const out = parseSuggestions(
            '```json\n[{"reason":"12 khách hỏi kem chống nắng","text":"Da dầu — đi nắng?"},{"reason":"","text":""}]\n```',
            3
        );
        expect(out).toEqual([
            { reason: '12 khách hỏi kem chống nắng', text: 'Da dầu, đi nắng?' },
        ]);
    });

    it('keeps at most the number asked for', () => {
        const list = JSON.stringify(
            [1, 2, 3].map(i => ({ reason: `r${i}`, text: `t${i}` }))
        );
        expect(parseSuggestions(list, 2)).toHaveLength(2);
    });

    it('returns nothing for an answer that is not a list', () => {
        expect(parseSuggestions('Sorry, I cannot help', 3)).toEqual([]);
        expect(parseSuggestions('[1, null, {"text": 2}]', 3)).toEqual([]);
    });

    it('cuts a text over the limit at a word', () => {
        const [s] = parseSuggestions(
            JSON.stringify([{ reason: 'r', text: 'một hai ba bốn năm' }]),
            1,
            12
        );
        expect(s.text).toBe('một hai ba');
    });
});

describe('suggestPrompt', () => {
    const ctx = {
        shopName: 'Lumi',
        knowledge: [{ title: 'Kem chống nắng', content: 'SPF50' }],
        offers: [{ name: 'Tết', text: 'Giảm 15%' }],
        questions: ['Da dầu dùng được không?'],
        shoppingDays: ['12/12 (sale 12/12)'],
    };

    it('reads only the sources the shop ticked, and says what to avoid', () => {
        const { instructions, state } = suggestPrompt(
            ctx,
            3,
            [ENUM_MARKETING_POST_SUGGEST_SOURCE.KNOWLEDGE],
            'giá shop khác'
        );
        expect(instructions).toContain('đúng 3 bài');
        expect(instructions).toContain('Không được nhắc đến: giá shop khác.');
        expect(state).toContain('Kem chống nắng: SPF50');
        expect(state).not.toContain('Giảm 15%');
        expect(state).not.toContain('Da dầu');
        expect(state).not.toContain('12/12');
    });
});
