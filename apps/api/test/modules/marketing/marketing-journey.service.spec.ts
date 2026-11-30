import { ENUM_MARKETING_STEP_TYPE as T } from 'src/modules/marketing/enums/marketing-journey.enum';
import {
    ENUM_MARKETING_SEND_MODE as M,
    ENUM_MARKETING_SKIP_REASON as R,
} from 'src/modules/marketing/enums/marketing-send.enum';
import { MarketingJourneyService } from 'src/modules/marketing/services/marketing-journey.service';

const HOUR = 3_600_000;
// 10:00 in Asia/Ho_Chi_Minh, inside the default 09:00-20:00.
const now = new Date('2026-11-22T03:00:00.000Z');

describe('MarketingJourneyService', () => {
    const journeys = {
        claimDue: jest.fn(),
        moveTo: jest.fn(),
        end: jest.fn(),
        replied: jest.fn(),
        undelivered: jest.fn(),
        orderedSince: jest.fn(),
    };
    const ledger = { blockReason: jest.fn() };
    const sends = { dispatch: jest.fn() };
    const settings = { rules: jest.fn() };
    const conversations = {
        lastInboundByCustomerChannel: jest.fn(),
        findOneById: jest.fn(),
    };
    const flags = { isEnabled: jest.fn() };
    const config = { get: () => 'Asia/Ho_Chi_Minh' };
    const tags = { apply: jest.fn() };
    const conversationService = { triggerHandoff: jest.fn() };
    const moduleRef = {
        get: (type: { name: string }) =>
            type.name === 'CustomerTagAssignmentService'
                ? tags
                : conversationService,
    };
    const service = new MarketingJourneyService(
        journeys as any,
        ledger as any,
        sends as any,
        settings as any,
        conversations as any,
        flags as any,
        config as any,
        moduleRef as any
    );

    // Chờ 2 giờ, Tin 1, Chờ 6 giờ, Nếu đã trả lời: có (dừng) / chưa (Tin 2,
    // Gắn nhãn, Chuyển cho nhân viên).
    const send = {
        id: 'send1',
        workspace: { id: 'ws1' },
        audience: { preset: 'ASKED_PRICE' },
        mode: M.AUTO,
        active: true,
        stopOnOrder: true,
        stopOnReply: true,
        steps: [
            { type: T.WAIT, hours: 2 },
            { type: T.SEND, message: 0 },
            { type: T.WAIT, hours: 6 },
            {
                type: T.IF_REPLIED,
                yes: [],
                no: [
                    { type: T.SEND, message: 1 },
                    { type: T.TAG, tagId: 'tag-call' },
                    { type: T.HANDOVER },
                ],
            },
        ],
    };
    const journey = (path: number[], over: object = {}) => ({
        id: `j-${path.join('.')}`,
        send,
        customer: { id: 'lan' },
        path,
        startedAt: new Date(now.getTime() - 3 * HOUR),
        ...over,
    });

    beforeEach(() => {
        jest.resetAllMocks();
        flags.isEnabled.mockResolvedValue(true);
        ledger.blockReason.mockResolvedValue(null);
        journeys.orderedSince.mockResolvedValue(false);
        journeys.replied.mockResolvedValue(false);
        journeys.undelivered.mockResolvedValue(false);
        sends.dispatch.mockImplementation(
            async (_send, recipients: { customerId: string }[]) =>
                new Set(recipients.map(r => r.customerId))
        );
        settings.rules.mockResolvedValue({
            sendFrom: '09:00',
            sendTo: '20:00',
        });
    });

    it('waits the step hours, then moves on', async () => {
        journeys.claimDue.mockResolvedValue([journey([0])]);

        await service.runDue(now);

        expect(journeys.moveTo).toHaveBeenCalledWith(
            'j-0',
            [1],
            new Date(now.getTime() + 2 * HOUR)
        );
        expect(sends.dispatch).not.toHaveBeenCalled();
    });

    it('sends together the customers due the same message, then moves each on', async () => {
        journeys.claimDue.mockResolvedValue([
            journey([1]),
            journey([1], { id: 'j-minh', customer: { id: 'minh' } }),
        ]);

        await service.runDue(now);

        expect(sends.dispatch).toHaveBeenCalledTimes(1);
        expect(sends.dispatch).toHaveBeenCalledWith(
            send,
            [
                { customerId: 'lan', journeyId: 'j-1' },
                { customerId: 'minh', journeyId: 'j-minh' },
            ],
            0,
            now
        );
        expect(journeys.moveTo).toHaveBeenCalledWith('j-1', [2], now);
    });

    it('holds a send until the shop hours open', async () => {
        const night = new Date('2026-11-22T15:00:00.000Z'); // 22:00
        journeys.claimDue.mockResolvedValue([journey([1])]);

        await service.runDue(night);

        expect(sends.dispatch).not.toHaveBeenCalled();
        expect(journeys.moveTo).toHaveBeenCalledWith(
            'j-1',
            [1],
            new Date('2026-11-23T02:00:00.000Z') // 09:00 next day
        );
    });

    it('sends Tin 2 to a customer who did not answer', async () => {
        journeys.claimDue.mockResolvedValue([journey([3])]);

        await service.runDue(now);

        expect(sends.dispatch).toHaveBeenCalledWith(
            send,
            [{ customerId: 'lan', journeyId: 'j-3' }],
            1,
            now
        );
        expect(journeys.moveTo).toHaveBeenCalledWith('j-3', [3, 1, 1], now);
    });

    it('ends at an empty "Có" branch for a customer who answered', async () => {
        journeys.claimDue.mockResolvedValue([journey([3])]);
        journeys.replied.mockResolvedValue(true);

        await service.runDue(now);

        expect(sends.dispatch).not.toHaveBeenCalled();
        expect(journeys.end).toHaveBeenCalledWith('j-3');
    });

    it('tags, hands over and finishes in one run', async () => {
        journeys.claimDue.mockResolvedValue([journey([3, 1, 1])]);
        conversations.lastInboundByCustomerChannel.mockResolvedValue([
            {
                conversationId: 'old',
                lastInboundAt: new Date(now.getTime() - 9 * HOUR),
            },
            {
                conversationId: 'zalo',
                lastInboundAt: new Date(now.getTime() - HOUR),
            },
        ]);
        conversations.findOneById.mockImplementation(async (id: string) => ({
            id,
            chatbot: { primaryLanguage: 'en' },
        }));

        await service.runDue(now);

        expect(tags.apply).toHaveBeenCalledWith('lan', 'tag-call', 'ws1', {
            actor: 'BOT',
        });
        expect(conversations.findOneById).toHaveBeenCalledWith('zalo', {
            populate: ['chatbot'],
        });
        expect(conversationService.triggerHandoff).toHaveBeenCalledWith(
            expect.objectContaining({ id: 'zalo' }),
            'ws1',
            'marketing_step',
            'en'
        );
        expect(journeys.end).toHaveBeenCalledWith('j-3.1.1');
    });

    it('goes on when the tag was deleted', async () => {
        journeys.claimDue.mockResolvedValue([journey([3, 1, 1])]);
        tags.apply.mockRejectedValue(new Error('customerTag.error.notFound'));
        conversations.lastInboundByCustomerChannel.mockResolvedValue([]);

        await service.runDue(now);

        expect(journeys.end).toHaveBeenCalledWith('j-3.1.1');
    });

    it.each([
        [
            'sent the stop word',
            () => ledger.blockReason.mockResolvedValue(R.OPTED_OUT),
            'OPTED_OUT',
        ],
        [
            'ordered',
            () => journeys.orderedSince.mockResolvedValue(true),
            'ORDERED',
        ],
        ['answered', () => journeys.replied.mockResolvedValue(true), 'REPLIED'],
    ])('stops a customer who %s', async (_, arrange, reason) => {
        arrange();
        journeys.claimDue.mockResolvedValue([journey([2])]);

        await service.runDue(now);

        expect(journeys.end).toHaveBeenCalledWith('j-2', reason);
        expect(journeys.moveTo).not.toHaveBeenCalled();
    });

    // #658 Q6: a pause or Khó chịu blocks the message at delivery; it does
    // not end the steps, which only the stop keyword does.
    it.each([R.PAUSED, R.HOSTILE])(
        'keeps the steps for a customer now blocked as %s',
        async reason => {
            ledger.blockReason.mockResolvedValue(reason);
            journeys.claimDue.mockResolvedValue([journey([1])]);
            conversations.lastInboundByCustomerChannel.mockResolvedValue([]);

            await service.runDue(now);

            expect(journeys.end).not.toHaveBeenCalledWith('j-1', 'OPTED_OUT');
        }
    );

    it('keeps going after an order or a reply when the send says so', async () => {
        journeys.orderedSince.mockResolvedValue(true);
        journeys.replied.mockResolvedValue(true);
        journeys.claimDue.mockResolvedValue([
            journey([2], {
                send: { ...send, stopOnOrder: false, stopOnReply: false },
            }),
        ]);

        await service.runDue(now);

        expect(journeys.end).not.toHaveBeenCalled();
        expect(journeys.moveTo).toHaveBeenCalled();
    });

    it('stops everyone on an AUTO send the shop turned off', async () => {
        journeys.claimDue.mockResolvedValue([
            journey([1], { send: { ...send, active: false } }),
        ]);

        await service.runDue(now);

        expect(journeys.end).toHaveBeenCalledWith('j-1', 'TURNED_OFF');
        expect(sends.dispatch).not.toHaveBeenCalled();
    });

    it('leaves customers where they are while Tiếp thị is off', async () => {
        flags.isEnabled.mockResolvedValue(false);
        journeys.claimDue.mockResolvedValue([journey([1])]);

        await service.runDue(now);

        expect(journeys.moveTo).toHaveBeenCalledWith(
            'j-1',
            [1],
            new Date(now.getTime() + HOUR)
        );
        expect(sends.dispatch).not.toHaveBeenCalled();
    });

    it('keeps running the others when one customer fails', async () => {
        ledger.blockReason
            .mockRejectedValueOnce(new Error('db'))
            .mockResolvedValue(null);
        journeys.claimDue.mockResolvedValue([
            journey([1]),
            journey([1], { id: 'j-minh', customer: { id: 'minh' } }),
        ]);

        await service.runDue(now);

        expect(sends.dispatch).toHaveBeenCalledWith(
            send,
            [{ customerId: 'minh', journeyId: 'j-minh' }],
            0,
            now
        );
    });

    it('ends the steps for a customer whose message did not go out', async () => {
        journeys.claimDue.mockResolvedValue([
            journey([1]),
            journey([1], { id: 'j-minh', customer: { id: 'minh' } }),
        ]);
        sends.dispatch.mockResolvedValue(new Set(['minh']));

        await service.runDue(now);

        expect(journeys.end).toHaveBeenCalledWith('j-1', 'NOT_SENT');
        expect(journeys.end).not.toHaveBeenCalledWith('j-minh', 'NOT_SENT');
    });

    it('ends the steps once a message they sent was skipped or failed', async () => {
        journeys.claimDue.mockResolvedValue([journey([2])]);
        journeys.undelivered.mockResolvedValue(true);

        await service.runDue(now);

        expect(journeys.undelivered).toHaveBeenCalledWith('j-2');
        expect(journeys.end).toHaveBeenCalledWith('j-2', 'NOT_SENT');
        expect(journeys.moveTo).not.toHaveBeenCalled();
    });

    it('still sends the other messages when one send fails', async () => {
        journeys.claimDue.mockResolvedValue([
            journey([1]),
            journey([3, 1, 0], { id: 'j-minh', customer: { id: 'minh' } }),
        ]);
        sends.dispatch
            .mockRejectedValueOnce(new Error('settings down'))
            .mockResolvedValueOnce(new Set(['minh']));

        await service.runDue(now);

        expect(sends.dispatch).toHaveBeenCalledTimes(2);
        expect(sends.dispatch).toHaveBeenLastCalledWith(
            send,
            [{ customerId: 'minh', journeyId: 'j-minh' }],
            1,
            now
        );
    });
});
