import { ENUM_MARKETING_POST_SUGGEST_SOURCE } from 'src/modules/marketing/enums/marketing-post.enum';
import {
    missingPillar,
    occasionSlot,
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
            {
                reason: '12 khách hỏi kem chống nắng',
                text: 'Da dầu, đi nắng?',
                pillar: null,
            },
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
        profile: '',
        pillars: [],
        missingPillar: null,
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

    it('adds the content profile and asks for a pillar per post', () => {
        const { instructions } = suggestPrompt(
            {
                ...ctx,
                profile: 'Hồ sơ nội dung của shop:\nTừ ngữ nên dùng: nóng hổi.',
                pillars: ['Món mới', 'Hậu trường'],
                missingPillar: 'Hậu trường',
            },
            2,
            [ENUM_MARKETING_POST_SUGGEST_SOURCE.KNOWLEDGE],
            null
        );
        expect(instructions).toContain('Từ ngữ nên dùng: nóng hổi.');
        expect(instructions).toContain(
            'Mỗi bài thuộc đúng một trụ cột: Món mới, Hậu trường.'
        );
        expect(instructions).toContain('ưu tiên trụ cột "Hậu trường"');
        expect(instructions).toContain('"pillar": "tên trụ cột"');
    });
});

describe('parseSuggestions pillar', () => {
    it("keeps a pillar only when it names one of the shop's", () => {
        const list = parseSuggestions(
            JSON.stringify([
                { reason: 'r', text: 'a', pillar: 'món mới ' },
                { reason: 'r', text: 'b', pillar: 'Khác' },
                { reason: 'r', text: 'c' },
            ]),
            3,
            500,
            ['Món mới']
        );
        expect(list.map(s => s.pillar)).toEqual(['Món mới', null, null]);
    });
});

describe('missingPillar', () => {
    const pillars = [
        { name: 'Món mới', target: 40 },
        { name: 'Hậu trường', target: 20 },
        { name: 'Ưu đãi', target: 40 },
    ];

    it('picks the pillar furthest under its target share', () => {
        expect(
            missingPillar(pillars, {
                'Món mới': 6,
                'Hậu trường': 0,
                'Ưu đãi': 4,
            })
        ).toBe('Hậu trường');
    });

    it('picks the biggest target when nothing was posted yet', () => {
        expect(missingPillar(pillars, {})).toBe('Món mới');
    });

    it('is null without pillars', () => {
        expect(missingPillar([], { x: 1 })).toBeNull();
    });
});

describe('upcomingShoppingDays with shop dates', () => {
    it("adds the shop's own dates in the window", () => {
        const days = upcomingShoppingDays(
            new Date('2026-12-25T03:00:00Z'),
            'Asia/Ho_Chi_Minh',
            [{ name: 'Sinh nhật quán', month: 1, day: 5, year: null }]
        );
        expect(days).toEqual(['1/1 (Tết Dương lịch)', '5/1 (Sinh nhật quán)']);
    });
});

describe('occasionSlot', () => {
    const now = local('2026-12-25T10:30:00');

    it("puts the post on the date at Gợi ý's time", () => {
        expect(occasionSlot('2026-12-31', '20:00', now, TZ)).toEqual(
            local('2026-12-31T20:00:00')
        );
    });

    it('moves it past the hour of lead time when that time is too soon', () => {
        expect(occasionSlot('2026-12-25', '09:00', now, TZ)).toEqual(
            local('2026-12-25T12:00:00')
        );
    });

    it('takes the next whole hour when the lead time ends right on one', () => {
        const onTheHour = local('2026-12-25T10:00:00');
        expect(occasionSlot('2026-12-25', '09:00', onTheHour, TZ)).toEqual(
            local('2026-12-25T11:00:00')
        );
    });

    it('has no slot for a day that has passed or does not exist', () => {
        expect(occasionSlot('2026-12-24', '20:00', now, TZ)).toBeNull();
        expect(occasionSlot('2027-02-31', '20:00', now, TZ)).toBeNull();
    });
});

describe('suggestPrompt occasion', () => {
    it('names the date the post is for', () => {
        const { instructions } = suggestPrompt(
            {
                shopName: 'Lumi',
                knowledge: [],
                offers: [],
                questions: [],
                shoppingDays: ['Tất niên (31/12)'],
                profile: '',
                pillars: [],
                missingPillar: null,
                occasion: 'Tất niên (31/12)',
            },
            1,
            [ENUM_MARKETING_POST_SUGGEST_SOURCE.HOLIDAYS],
            null
        );
        expect(instructions).toContain('viết cho dịp Tất niên (31/12)');
    });
});
