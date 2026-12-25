import { ENUM_ACCOUNT_TYPE } from 'src/modules/account/enums/account.enum';
import { ENUM_CUSTOMER_JOURNEY_STAGE as S } from 'src/modules/customer/enums/customer-marketing.enum';
import { ENUM_MARKETING_TODO as T } from 'src/modules/marketing/enums/marketing-overview.enum';
import { MarketingOverviewService } from 'src/modules/marketing/services/marketing-overview.service';

const todo = (count: number, excluded = 0) => ({ count, excluded });

const SEND_RULES = {
    maxPer30Days: 3,
    restAfter: 3,
    restDays: 30,
    sendFrom: '09:00',
    sendTo: '20:00',
    timezone: 'UTC',
};

describe('MarketingOverviewService', () => {
    const now = new Date('2026-11-20T00:00:00.000Z');
    const repository = {
        stageCounts: jest.fn(),
        moves: jest.fn(),
        funnel: jest.fn(),
        now: jest.fn(),
        optOuts: jest.fn(),
        results: jest.fn(),
        nudges: jest.fn(),
        published: jest.fn(),
    };
    const settings = { rules: jest.fn() };
    // The shop's day, as HelperDateService gives it in the app timezone (UTC).
    const helperDate = {
        formatToIsoDate: (date: Date) => date.toISOString().slice(0, 10),
    };
    const service = new MarketingOverviewService(
        repository as any,
        settings as any,
        helperDate as any
    );

    beforeEach(() => {
        jest.resetAllMocks();
        settings.rules.mockResolvedValue(SEND_RULES);
        repository.stageCounts.mockResolvedValue([
            { stage: S.ASKED_PRICE, current: 4, previous: 6 },
            { stage: S.NEW, current: 10, previous: 8 },
        ]);
        repository.moves.mockResolvedValue([
            { from: S.ASKED_PRICE, to: S.BOUGHT_ONCE, count: 3 },
        ]);
        repository.funnel.mockResolvedValue([
            { platform: ENUM_ACCOUNT_TYPE.ZALO_PAGE, stage: S.NEW, count: 2 },
            {
                platform: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                stage: S.NEW,
                count: 5,
            },
            {
                platform: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                stage: S.ASKED_PRICE,
                count: 3,
            },
            {
                platform: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                stage: S.BOUGHT_REPEAT,
                count: 1,
            },
        ]);
        repository.now.mockResolvedValue({
            total: 14,
            dormant: 2,
            paused: 1,
            todos: {
                [T.NEW]: todo(3),
                [T.INTERESTED]: todo(0),
                [T.ASKED_PRICE]: todo(2, 1),
                [T.CROSS_SELL]: todo(0),
                [T.REPURCHASE]: todo(1),
                [T.WIN_BACK]: todo(0),
            },
            todoTotal: todo(6, 1),
        });
        repository.optOuts.mockResolvedValue({ current: 2, previous: 1 });
        repository.published.mockResolvedValue({ current: 2, previous: 5 });
        repository.results.mockResolvedValue({
            sent: { current: 200, previous: 160 },
            replied: { current: 12, previous: 16 },
            orders: { current: 9, previous: 0 },
        });
        repository.nudges.mockResolvedValue({
            enabled: true,
            sent: { current: 40, previous: 30 },
            replied: { current: 14, previous: 9 },
            orders: { current: 5, previous: 2 },
            notNeeded: { current: 11, previous: 8 },
        });
    });

    it('measures everything against the same workspace, instant and send rules', async () => {
        await service.get('ws1', 7, now);

        for (const query of Object.values(repository)) {
            expect(query).toHaveBeenCalledWith({
                workspaceId: 'ws1',
                now,
                days: 7,
                today: '2026-11-20',
                rules: expect.objectContaining({ maxPer30Days: 3 }),
            });
        }
    });

    it('counts the send rules on the day a send would go out, as the preview does', async () => {
        const late = new Date('2026-11-20T22:00:00.000Z');
        await service.get('ws1', 7, late);

        expect(repository.now).toHaveBeenCalledWith(
            expect.objectContaining({ now: late, today: '2026-11-21' })
        );
    });

    it('compares against the start of the chosen range', async () => {
        const overview = await service.get('ws1', 30, now);

        expect(overview.days).toBe(30);
        expect(overview.since).toEqual(new Date('2026-10-21T00:00:00.000Z'));
    });

    it('lists every stage in order, with zero for stages nobody is at', async () => {
        const overview = await service.get('ws1', 7, now);

        expect(overview.stages).toEqual([
            { stage: S.NEW, current: 10, previous: 8 },
            { stage: S.INTERESTED, current: 0, previous: 0 },
            { stage: S.ASKED_PRICE, current: 4, previous: 6 },
            { stage: S.BOUGHT_ONCE, current: 0, previous: 0 },
            { stage: S.BOUGHT_REPEAT, current: 0, previous: 0 },
        ]);
        expect(overview.days).toBe(7);
        expect(overview.since).toEqual(new Date('2026-11-13T00:00:00.000Z'));
    });

    it('counts each funnel step as the customers who reached it or a later one', async () => {
        const overview = await service.get('ws1', 7, now);

        expect(overview.funnel).toEqual([
            {
                platform: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                stages: [
                    { stage: S.NEW, count: 9 },
                    { stage: S.INTERESTED, count: 4 },
                    { stage: S.ASKED_PRICE, count: 4 },
                    { stage: S.BOUGHT_ONCE, count: 1 },
                    { stage: S.BOUGHT_REPEAT, count: 1 },
                ],
            },
            {
                platform: ENUM_ACCOUNT_TYPE.ZALO_PAGE,
                stages: [
                    { stage: S.NEW, count: 2 },
                    { stage: S.INTERESTED, count: 0 },
                    { stage: S.ASKED_PRICE, count: 0 },
                    { stage: S.BOUGHT_ONCE, count: 0 },
                    { stage: S.BOUGHT_REPEAT, count: 0 },
                ],
            },
        ]);
    });

    it('returns the Việc nên làm rows in stage order, with totals and health', async () => {
        const overview = await service.get('ws1', 7, now);

        expect(overview.todos.map(row => row.key)).toEqual([
            T.NEW,
            T.INTERESTED,
            T.ASKED_PRICE,
            T.CROSS_SELL,
            T.REPURCHASE,
            T.WIN_BACK,
        ]);
        expect(overview.todos[2]).toEqual({
            key: T.ASKED_PRICE,
            count: 2,
            excluded: 1,
        });
        expect(overview.todoTotal).toEqual(todo(6, 1));
        expect(overview).toMatchObject({
            total: 14,
            dormant: 2,
            moves: [{ from: S.ASKED_PRICE, to: S.BOUGHT_ONCE, count: 3 }],
            health: { optOuts: 2, optOutsPrevious: 1, paused: 1 },
        });
    });

    it('reports offers sent, the reply rate in percent and orders after an offer', async () => {
        const overview = await service.get('ws1', 7, now);

        expect(overview.health).toMatchObject({
            sent: 200,
            sentPrevious: 160,
            replyRate: 6,
            replyRatePrevious: 10,
            orders: 9,
            ordersPrevious: 0,
        });
    });

    it('counts the customers who replied and the posts that went out, for Tổng quan', async () => {
        const overview = await service.get('ws1', 7, now);

        expect(overview.health).toMatchObject({
            replied: 12,
            repliedPrevious: 16,
            posts: 2,
            postsPrevious: 5,
        });
    });

    it('leaves the reply rate empty for a range with nothing sent', async () => {
        repository.results.mockResolvedValue({
            sent: { current: 0, previous: 0 },
            replied: { current: 0, previous: 0 },
            orders: { current: 0, previous: 0 },
        });

        const overview = await service.get('ws1', 7, now);

        expect(overview.health.replyRate).toBeNull();
        expect(overview.health.replyRatePrevious).toBeNull();
    });

    it('reports the bot nudges to customers who asked the price', async () => {
        const overview = await service.get('ws1', 7, now);

        expect(overview.nudges).toEqual({
            sent: 40,
            sentPrevious: 30,
            replied: 14,
            repliedPrevious: 9,
            orders: 5,
            ordersPrevious: 2,
            notNeeded: 11,
            notNeededPrevious: 8,
        });
    });

    it('leaves the nudges out when no agent has them on', async () => {
        repository.nudges.mockResolvedValue({
            enabled: false,
            sent: { current: 3, previous: 0 },
            replied: { current: 0, previous: 0 },
            orders: { current: 0, previous: 0 },
            notNeeded: { current: 0, previous: 0 },
        });

        const overview = await service.get('ws1', 7, now);

        expect(overview.nudges).toBeNull();
    });
});
