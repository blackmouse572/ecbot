import { ENUM_MARKETING_PROFILE_SOURCE as PSRC } from 'src/modules/marketing/enums/marketing-profile.enum';
import { ENUM_ACCOUNT_TYPE } from 'src/modules/account/enums/account.enum';
import { MARKETING_POST_WRITE_TIMEOUT_MS } from 'src/modules/marketing/constants/marketing-post.constant';
import {
    ENUM_MARKETING_POST_PROCESS,
    ENUM_MARKETING_POST_SUGGEST_SOURCE as SRC,
} from 'src/modules/marketing/enums/marketing-post.enum';
import { MarketingPostSuggestService } from 'src/modules/marketing/services/marketing-post-suggest.service';

const TZ = 'Asia/Ho_Chi_Minh';
const local = (iso: string) => new Date(`${iso}+07:00`);
const MONDAY_7AM = local('2026-12-07T07:00:00');

const on = {
    enabled: true,
    perWeek: 3,
    time: '20:00',
    days: [2, 4, 6],
    accountIds: ['fb', 'ig', 'tg'],
    sources: [SRC.KNOWLEDGE, SRC.QUESTIONS],
    avoid: 'giá shop khác',
};

function setup(postSuggest: object | null = on) {
    const saved: any = postSuggest
        ? { postSuggest, workspace: { id: 'ws', name: 'Lumi' } }
        : null;
    const settingsRepository = {
        findOne: jest.fn(async () => saved),
        save: jest.fn(async (s: unknown) => s),
        create: jest.fn(async (s: unknown) => s),
        getEntityManager: () => ({
            getReference: (_: unknown, id: string) => ({ id }),
        }),
        findPostSuggestDue: jest.fn(async () => ['ws']),
    };
    const postRepository = {
        deleteSuggestions: jest.fn(),
        suggestKnowledge: jest.fn(async () => [
            { title: 'Kem chống nắng', content: 'SPF50' },
        ]),
        suggestOffers: jest.fn(async () => []),
        suggestQuestions: jest.fn(async () => ['Da dầu dùng được không?']),
        countByPillar: jest.fn(async () => ({})),
    };
    const profileService = {
        read: jest.fn(async () => ({
            messages: [],
            pillars: [],
            voice: null,
            facts: null,
            competitors: [],
            shopDates: [],
        })),
    };
    const postService = { createSuggestion: jest.fn() };
    const accounts = [
        { id: 'fb', type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE },
        { id: 'ig', type: ENUM_ACCOUNT_TYPE.INSTAGRAM_PAGE },
        { id: 'tg', type: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT },
    ];
    const accountRepository = { find: jest.fn(async () => accounts) };
    const ai = {
        write: jest.fn(async () => ({
            text: JSON.stringify([
                { reason: '12 khách hỏi kem chống nắng', text: 'Bài 1' },
                { reason: 'Sản phẩm mới', text: 'Bài 2' },
            ]),
            usage: { input: 1, output: 1 },
            model: 'm',
        })),
    };
    const cloudTasks = { enqueue: jest.fn() };
    const config = { get: () => TZ };
    const meter = {
        check: jest.fn(async () => ({ allowed: true })),
        record: jest.fn(async () => undefined),
    };
    const service = new MarketingPostSuggestService(
        settingsRepository as any,
        postRepository as any,
        postService as any,
        profileService as any,
        accountRepository as any,
        ai as any,
        cloudTasks as any,
        config as any,
        meter as any
    );
    return {
        saved,
        settingsRepository,
        postRepository,
        postService,
        profileService,
        accountRepository,
        ai,
        cloudTasks,
        meter,
        service,
    };
}

describe('MarketingPostSuggestService.suggest', () => {
    it("writes the week's posts from the ticked sources, on the chosen days, to accounts a text post can go to", async () => {
        const t = setup();

        const made = await t.service.suggest('ws', MONDAY_7AM);

        expect(made).toBe(2);
        expect(t.postRepository.suggestKnowledge).toHaveBeenCalled();
        expect(t.postRepository.suggestQuestions).toHaveBeenCalled();
        expect(t.postRepository.suggestOffers).not.toHaveBeenCalled();
        const [instructions, state] = t.ai.write.mock.calls[0] as any;
        expect(instructions).toContain('đúng 3 bài');
        expect(instructions).toContain('giá shop khác');
        expect(state).toContain('Kem chống nắng');
        expect(instructions).toContain('không quá 4096 ký tự');
        // A week of posts takes longer to write than the 8 s decision default.
        expect((t.ai.write.mock.calls[0] as any)[2]).toBe(
            MARKETING_POST_WRITE_TIMEOUT_MS
        );
        expect(t.meter.record).toHaveBeenCalled();
        // The week is marked, so the hourly catch-up leaves it alone.
        expect(t.saved.postSuggest.lastWeek).toBe('2026-12-07');

        expect(t.postRepository.deleteSuggestions).toHaveBeenCalledWith('ws');
        const calls = t.postService.createSuggestion.mock.calls;
        expect(calls).toHaveLength(2);
        expect(calls[0][1]).toEqual({
            reason: '12 khách hỏi kem chống nắng',
            text: 'Bài 1',
            pillar: null,
            scheduledAt: local('2026-12-08T20:00:00'),
        });
        expect(calls[1][1].scheduledAt).toEqual(local('2026-12-10T20:00:00'));
        // Instagram needs a picture; a suggestion has none yet.
        expect(calls[0][2].map((a: any) => a.id)).toEqual(['fb', 'tg']);
    });

    it("writes in the shop's voice, fills the short pillar and files each post under one", async () => {
        const t = setup();
        t.profileService.read.mockResolvedValueOnce({
            messages: [],
            pillars: [
                { name: 'Món mới', target: 60, source: PSRC.USER },
                { name: 'Hậu trường', target: 40, source: PSRC.USER },
                { name: 'AI nghĩ', target: 10, source: PSRC.AI },
            ],
            voice: null,
            facts: {
                hotline: null,
                link: null,
                address: null,
                neverMention: 'đối thủ',
            },
            competitors: [],
            shopDates: [],
        } as any);
        t.postRepository.countByPillar.mockResolvedValueOnce({
            'Món mới': 5,
        } as any);
        t.ai.write.mockResolvedValueOnce({
            text: JSON.stringify([
                { reason: 'r', text: 'Bài 1', pillar: 'Hậu trường' },
            ]),
            usage: undefined,
            model: 'm',
        } as any);

        await t.service.suggest('ws', MONDAY_7AM);

        const [instructions] = t.ai.write.mock.calls[0] as any;
        expect(instructions).toContain('Không được nhắc đến: đối thủ.');
        // The profile's Không nhắc đến replaces the old Cài đặt gợi ý one.
        expect(instructions).not.toContain('giá shop khác');
        expect(instructions).toContain(
            'Mỗi bài thuộc đúng một trụ cột: Món mới, Hậu trường.'
        );
        expect(instructions).toContain('ưu tiên trụ cột "Hậu trường"');
        expect(t.postService.createSuggestion.mock.calls[0][1].pillar).toBe(
            'Hậu trường'
        );
    });

    it('drops the old Cài đặt gợi ý avoid once the shop has saved its facts, even empty', async () => {
        const t = setup();
        t.profileService.read.mockResolvedValueOnce({
            messages: [],
            pillars: [],
            voice: null,
            facts: {
                hotline: null,
                link: null,
                address: null,
                neverMention: null,
            },
            competitors: [],
            shopDates: [],
        } as any);
        t.ai.write.mockResolvedValueOnce({
            text: JSON.stringify([{ reason: 'r', text: 'Bài 1' }]),
            usage: undefined,
            model: 'm',
        } as any);

        await t.service.suggest('ws', MONDAY_7AM);

        const [instructions] = t.ai.write.mock.calls[0] as any;
        expect(instructions).not.toContain('giá shop khác');
    });

    it('keeps every suggestion within the shortest limit of the chosen channels', async () => {
        const t = setup();
        t.accountRepository.find.mockResolvedValueOnce([
            { id: 'fb', type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE },
            { id: 'th', type: ENUM_ACCOUNT_TYPE.THREADS_ACCOUNT },
        ] as any);
        t.ai.write.mockResolvedValueOnce({
            text: JSON.stringify([{ reason: 'r', text: 'chữ '.repeat(300) }]),
            usage: undefined,
            model: 'm',
        } as any);

        await t.service.suggest('ws', MONDAY_7AM);

        expect((t.ai.write.mock.calls[0] as any)[0]).toContain(
            'không quá 500 ký tự'
        );
        const text = t.postService.createSuggestion.mock.calls[0][1].text;
        expect(text.length).toBeLessThanOrEqual(500);
        expect(text.endsWith('chữ')).toBe(true);
    });

    it('does nothing when Gợi ý is off', async () => {
        const t = setup({ ...on, enabled: false });
        expect(await t.service.suggest('ws', MONDAY_7AM)).toBe(0);
        expect(t.ai.write).not.toHaveBeenCalled();
    });

    it('does nothing when the week has no slot left', async () => {
        const t = setup();
        expect(
            await t.service.suggest('ws', local('2026-12-12T21:00:00'))
        ).toBe(0);
        expect(t.ai.write).not.toHaveBeenCalled();
    });

    it('does nothing when the shop is out of AI budget', async () => {
        const t = setup();
        t.meter.check.mockResolvedValueOnce({ allowed: false } as any);
        expect(await t.service.suggest('ws', MONDAY_7AM)).toBe(0);
        expect(t.ai.write).not.toHaveBeenCalled();
    });

    it("keeps last week's suggestions when the model answers nothing usable", async () => {
        const t = setup();
        t.ai.write.mockResolvedValueOnce({
            text: 'xin lỗi',
            usage: undefined,
            model: 'm',
        } as any);
        expect(await t.service.suggest('ws', MONDAY_7AM)).toBe(0);
        expect(t.postRepository.deleteSuggestions).not.toHaveBeenCalled();
    });
});

describe('MarketingPostSuggestService.enqueueWeekly', () => {
    it("from Monday's suggestion hour, queues one task per workspace still due, named by the week", async () => {
        const t = setup();
        await t.service.enqueueWeekly(local('2026-12-07T07:20:00'));

        expect(t.settingsRepository.findPostSuggestDue).toHaveBeenCalledWith(
            '2026-12-07'
        );

        expect(t.cloudTasks.enqueue).toHaveBeenCalledWith(
            'marketing-post',
            ENUM_MARKETING_POST_PROCESS.SUGGEST,
            { workspaceId: 'ws' },
            { taskName: 'marketing-post-suggest-ws-2026-12-07' }
        );
    });

    it('catches up a missed Monday later in the week', async () => {
        const t = setup();
        await t.service.enqueueWeekly(local('2026-12-08T10:00:00'));
        expect(t.cloudTasks.enqueue).toHaveBeenCalledWith(
            'marketing-post',
            ENUM_MARKETING_POST_PROCESS.SUGGEST,
            { workspaceId: 'ws' },
            { taskName: 'marketing-post-suggest-ws-2026-12-07' }
        );
    });

    it('waits until the suggestion hour on Monday', async () => {
        const t = setup();
        await t.service.enqueueWeekly(local('2026-12-07T06:59:00'));
        expect(t.settingsRepository.findPostSuggestDue).not.toHaveBeenCalled();
        expect(t.cloudTasks.enqueue).not.toHaveBeenCalled();
    });
});

describe('MarketingPostSuggestService.updateSettings', () => {
    const body = { ...on, enabled: true, accountIds: ['fb'] };

    it('saves the form and writes suggestions now when it is turned on', async () => {
        const t = setup({ ...on, enabled: false });
        t.accountRepository.find.mockResolvedValueOnce([
            { id: 'fb', type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE },
        ] as any);

        const out = await t.service.updateSettings('ws', body);

        expect(t.saved.postSuggest).toMatchObject({
            enabled: true,
            accountIds: ['fb'],
        });
        expect(out.enabled).toBe(true);
        expect(t.cloudTasks.enqueue).toHaveBeenCalledWith(
            'marketing-post',
            ENUM_MARKETING_POST_PROCESS.SUGGEST,
            { workspaceId: 'ws' },
            {
                taskName: expect.stringMatching(
                    /^marketing-post-suggest-ws-now-/
                ),
            }
        );
    });

    it('keeps the saved settings when the first run cannot be queued', async () => {
        const t = setup({ ...on, enabled: false });
        t.accountRepository.find.mockResolvedValueOnce([
            { id: 'fb', type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE },
        ] as any);
        t.cloudTasks.enqueue.mockRejectedValueOnce(new Error('UNAVAILABLE'));

        const out = await t.service.updateSettings('ws', body);

        expect(out.enabled).toBe(true);
        expect(t.saved.postSuggest.enabled).toBe(true);
    });

    it('refuses to turn on with no account a text post can go to', async () => {
        const t = setup({ ...on, enabled: false });
        t.accountRepository.find.mockResolvedValueOnce([
            { id: 'ig', type: ENUM_ACCOUNT_TYPE.INSTAGRAM_PAGE },
        ] as any);

        await expect(
            t.service.updateSettings('ws', { ...body, accountIds: ['ig'] })
        ).rejects.toMatchObject({
            response: { message: 'marketingPost.error.suggestNoTextAccount' },
        });
        await expect(
            t.service.updateSettings('ws', { ...body, accountIds: [] })
        ).rejects.toThrow();
        expect(t.settingsRepository.save).not.toHaveBeenCalled();
    });

    it('does not write again when it was already on', async () => {
        const t = setup();
        t.accountRepository.find.mockResolvedValueOnce([
            { id: 'fb', type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE },
        ] as any);
        await t.service.updateSettings('ws', body);
        expect(t.cloudTasks.enqueue).not.toHaveBeenCalled();
    });

    it("refuses an account that is not this workspace's", async () => {
        const t = setup();
        t.accountRepository.find.mockResolvedValueOnce([] as any);
        await expect(t.service.updateSettings('ws', body)).rejects.toThrow();
        expect(t.settingsRepository.save).not.toHaveBeenCalled();
    });

    it('returns the defaults before the shop saves anything', async () => {
        const t = setup(null);
        const out = await t.service.getSettings('ws');
        expect(out).toMatchObject({
            enabled: false,
            perWeek: 3,
            time: '20:00',
        });
    });
});

describe('MarketingPostSuggestService.writeForOccasion', () => {
    const occasion = { date: '2026-12-31', name: 'Tất niên' };

    it("writes one post for the date, at Gợi ý's time, and keeps the week's other suggestions", async () => {
        const t = setup();
        t.postService.createSuggestion.mockResolvedValue({ id: 'p1' });

        const post = await t.service.writeForOccasion(
            'ws',
            'Lumi',
            occasion,
            MONDAY_7AM
        );

        expect(post).toEqual({ id: 'p1' });
        const [instructions, state] = t.ai.write.mock.calls[0] as any;
        expect(instructions).toContain('đúng 1 bài');
        expect(instructions).toContain('dịp Tất niên (31/12)');
        // Ngày lễ is read even when the shop left it unticked.
        expect(state).toContain('- Tất niên (31/12)');
        expect(t.meter.record).toHaveBeenCalled();
        expect(t.postRepository.deleteSuggestions).not.toHaveBeenCalled();
        const [, suggestion, accounts] =
            t.postService.createSuggestion.mock.calls[0];
        expect(suggestion).toEqual({
            reason: '12 khách hỏi kem chống nắng',
            text: 'Bài 1',
            pillar: null,
            scheduledAt: local('2026-12-31T20:00:00'),
        });
        expect(accounts.map((a: any) => a.id)).toEqual(['fb', 'tg']);
    });

    it('asks for channels first when Cài đặt gợi ý has none', async () => {
        const t = setup({ ...on, accountIds: [] });

        await expect(
            t.service.writeForOccasion('ws', 'Lumi', occasion, MONDAY_7AM)
        ).rejects.toMatchObject({
            response: { message: 'marketingPost.error.occasionNoAccounts' },
        });
        expect(t.ai.write).not.toHaveBeenCalled();
    });

    it('refuses a date that has passed, before any AI call', async () => {
        const t = setup();

        await expect(
            t.service.writeForOccasion(
                'ws',
                'Lumi',
                { date: '2026-12-01', name: 'Đã qua' },
                MONDAY_7AM
            )
        ).rejects.toMatchObject({
            response: { message: 'marketingPost.error.occasionPast' },
        });
        expect(t.ai.write).not.toHaveBeenCalled();
    });

    it('says so when the AI answer has no post in it', async () => {
        const t = setup();
        t.ai.write.mockResolvedValue({
            text: 'xin lỗi',
            usage: undefined,
            model: 'm',
        } as any);

        await expect(
            t.service.writeForOccasion('ws', 'Lumi', occasion, MONDAY_7AM)
        ).rejects.toMatchObject({
            response: { message: 'marketingPost.error.occasionFailed' },
        });
        expect(t.postService.createSuggestion).not.toHaveBeenCalled();
    });
});
