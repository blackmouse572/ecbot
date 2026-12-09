import { pickNudgeTime } from '@app/modules/platform/utils/abandoned-intent-time.util';
import { ENUM_CHATBOT_STATUS } from '@app/modules/chatbot/enums/chatbot.enum';
import { ENUM_CONVERSATION_STATUS } from '@app/modules/conversation/enums/conversation.enum';
import { ENUM_MESSAGE_DIRECTION } from '@app/modules/conversation/enums/message.enum';
import { ENUM_CUSTOMER_MARKETING_PERMISSION } from '@app/modules/customer/enums/customer-marketing.enum';
import { ICustomerMarketingSignal } from '@app/modules/customer/interfaces/customer-marketing-signal.interface';
import { AbandonedIntentFollowupService } from '@app/modules/platform/services/abandoned-intent-followup.service';
import { ENUM_WORKSPACE_STATUS } from '@app/modules/workspace/enums/workspace.enum';

// Saigon, Tuesday 2026-12-08. The customer asked the price at 10:00 local
// (03:00 UTC); the classifier runs 30 minutes later.
const NOW = new Date('2026-12-08T03:30:00Z');
const ASKED_AT = new Date('2026-12-08T03:00:00Z');

function makeConversation(overrides: Record<string, any> = {}) {
    return {
        id: 'conv-1',
        senderId: 'psid-1',
        status: ENUM_CONVERSATION_STATUS.OPEN,
        botEnabled: true,
        timezone: null,
        account: { id: 'acc-1', type: 'MESSENGER', repliesPaused: false },
        contactPoint: { id: 'cp-1' },
        chatbot: {
            id: 'bot-1',
            status: ENUM_CHATBOT_STATUS.ACTIVE,
            abandonedIntentFollowup: true,
            primaryLanguage: 'vi',
            agentProfile: undefined,
            workspace: { id: 'ws-1', status: ENUM_WORKSPACE_STATUS.ACTIVE },
        },
        ...overrides,
    };
}

const askedPrice: ICustomerMarketingSignal = {
    kind: 'asked_price',
    product_group: 'Serum',
    product_group_id: 'pg-serum',
    message_index: 0,
    quote: 'serum giá bao nhiêu, tối em xem lại',
};

function setup(
    opts: {
        conversation?: Record<string, any>;
        state?: Record<string, any> | null;
        existing?: Record<string, any>[];
        windowHours?: number | null | undefined;
    } = {}
) {
    const conversation = makeConversation(opts.conversation);
    const followupService = {
        schedule: jest.fn().mockResolvedValue('followup-1'),
    };
    const followupRepository = {
        find: jest.fn().mockResolvedValue(opts.existing ?? []),
    };
    const service = new AbandonedIntentFollowupService(
        {
            findOneById: jest.fn().mockResolvedValue(conversation),
        } as any,
        {
            findByCustomer: jest.fn().mockResolvedValue(opts.state ?? null),
        } as any,
        followupRepository as any,
        followupService as any,
        {
            get: () => ({
                capabilities: {
                    freeMessageWindowHours:
                        'windowHours' in opts ? opts.windowHours : 24,
                },
            }),
        } as any,
        {
            resolve: () => ({
                agent: 'Asia/Ho_Chi_Minh',
                customer: 'Asia/Ho_Chi_Minh',
            }),
        } as any
    );
    return { service, followupService, followupRepository };
}

const input = (overrides: Record<string, any> = {}) => ({
    conversationId: 'conv-1',
    customerId: 'cust-1',
    signals: [askedPrice],
    messages: [
        {
            id: 'm-1',
            dateSent: ASKED_AT,
            direction: ENUM_MESSAGE_DIRECTION.INBOUND,
        },
        {
            id: 'm-2',
            dateSent: new Date('2026-12-08T03:00:10Z'),
            direction: ENUM_MESSAGE_DIRECTION.OUTBOUND,
        },
    ],
    followupHour: 20,
    customerUpset: false,
    purchases: 0,
    ...overrides,
});

describe('AbandonedIntentFollowupService', () => {
    beforeEach(() => {
        jest.useFakeTimers({ now: NOW });
    });
    afterEach(() => {
        jest.useRealTimers();
    });

    it('schedules one nudge at the hour the customer named', async () => {
        const { service, followupService } = setup();

        await expect(service.consider(input())).resolves.toBe('followup-1');

        // 20:00 local is 13:00 UTC: 570 minutes after 03:30 UTC.
        expect(followupService.schedule).toHaveBeenCalledWith(
            expect.objectContaining({
                conversationId: 'conv-1',
                chatbotId: 'bot-1',
                userId: 'psid-1',
                providerId: 'acc-1',
                customerId: 'cust-1',
                contactPointId: 'cp-1',
                reason: 'abandoned_intent:pg-serum',
                triggerMessageId: 'm-1',
                prompt: expect.stringContaining('Serum'),
            }),
            { delayMinutes: 570 }
        );
    });

    it('words the nudge in English for an English agent', async () => {
        const { service, followupService } = setup({
            conversation: {
                chatbot: {
                    ...makeConversation().chatbot,
                    primaryLanguage: 'en',
                },
            },
        });

        await service.consider(input());

        expect(followupService.schedule.mock.calls[0][0].prompt).toMatch(
            /^Automatic: the customer asked the price of "Serum"/
        );
    });

    it('plans from the newest customer message', async () => {
        const { service, followupService } = setup();
        const base = input();

        await service.consider(
            input({
                messages: [
                    ...base.messages,
                    {
                        id: 'm-3',
                        dateSent: new Date('2026-12-08T03:05:00Z'),
                        direction: ENUM_MESSAGE_DIRECTION.INBOUND,
                    },
                ],
            })
        );

        expect(followupService.schedule).toHaveBeenCalledWith(
            expect.objectContaining({ triggerMessageId: 'm-3' }),
            expect.anything()
        );
    });

    it('nudges about the shop when no product group fits', async () => {
        const { service, followupService } = setup();

        await service.consider(
            input({
                signals: [
                    {
                        ...askedPrice,
                        kind: 'interest',
                        product_group: '',
                        product_group_id: null,
                    },
                ],
            })
        );

        expect(followupService.schedule).toHaveBeenCalledWith(
            expect.objectContaining({ reason: 'abandoned_intent:shop' }),
            expect.anything()
        );
    });

    it.each([
        ['no price question or interest', { signals: [] }],
        ['an unhappy customer', { customerUpset: true }],
        [
            'a hostile customer',
            {
                signals: [askedPrice, { kind: 'hostile', message_index: 0 }],
            },
        ],
        ['a booking or order in the conversation', { purchases: 1 }],
    ])('sends nothing for %s', async (_label, overrides) => {
        const { service, followupService } = setup();

        await expect(service.consider(input(overrides))).resolves.toBeNull();
        expect(followupService.schedule).not.toHaveBeenCalled();
    });

    it.each([
        [
            'the agent switch is off',
            {
                chatbot: {
                    ...makeConversation().chatbot,
                    abandonedIntentFollowup: false,
                },
            },
        ],
        ['staff took over', { botEnabled: false }],
        ['the visitor is anonymous', { contactPoint: undefined }],
        [
            'the conversation is resolved',
            { status: ENUM_CONVERSATION_STATUS.RESOLVED },
        ],
        [
            'the agent is turned off',
            {
                chatbot: {
                    ...makeConversation().chatbot,
                    status: ENUM_CHATBOT_STATUS.INACTIVE,
                },
            },
        ],
        [
            'replies are paused on the channel',
            {
                account: {
                    ...makeConversation().account,
                    repliesPaused: true,
                },
            },
        ],
    ])('sends nothing when %s', async (_label, conversation) => {
        const { service, followupService } = setup({ conversation });

        await expect(service.consider(input())).resolves.toBeNull();
        expect(followupService.schedule).not.toHaveBeenCalled();
    });

    it.each([
        [
            'stopped messages',
            { permission: ENUM_CUSTOMER_MARKETING_PERMISSION.STOPPED },
        ],
        [
            'paused messages',
            {
                permission: ENUM_CUSTOMER_MARKETING_PERMISSION.PAUSED,
                permissionUntil: new Date('2027-01-01T00:00:00Z'),
            },
        ],
        ['is marked Khó chịu', { hostile: true }],
        [
            'ordered since asking',
            { lastOrderAt: new Date('2026-12-08T03:10:00Z') },
        ],
    ])('sends nothing when the customer %s', async (_label, state) => {
        const { service, followupService } = setup({ state });

        await expect(service.consider(input())).resolves.toBeNull();
        expect(followupService.schedule).not.toHaveBeenCalled();
    });

    it('nudges a customer whose pause has ended', async () => {
        const { service, followupService } = setup({
            state: {
                permission: ENUM_CUSTOMER_MARKETING_PERMISSION.PAUSED,
                permissionUntil: new Date('2026-12-01T00:00:00Z'),
            },
        });

        await service.consider(input());

        expect(followupService.schedule).toHaveBeenCalled();
    });

    it('nudges once per conversation and product group', async () => {
        const { service, followupService, followupRepository } = setup({
            existing: [{ id: 'old', reason: 'abandoned_intent:pg-serum' }],
        });

        await expect(service.consider(input())).resolves.toBeNull();
        expect(followupRepository.find).toHaveBeenCalledWith(
            expect.objectContaining({
                conversation: 'conv-1',
                reason: 'abandoned_intent:pg-serum',
            })
        );
        expect(followupService.schedule).not.toHaveBeenCalled();
    });

    it('sends nothing on a channel with no free messages', async () => {
        const { service, followupService } = setup({ windowHours: undefined });

        await expect(service.consider(input())).resolves.toBeNull();
        expect(followupService.schedule).not.toHaveBeenCalled();
    });

    it('picks the hour the customer usually writes when they named none', async () => {
        const { service, followupService } = setup();
        // Earlier messages at 15:00 local (08:00 UTC) on two days.
        const earlier = [
            new Date('2026-12-06T08:05:00Z'),
            new Date('2026-12-07T08:20:00Z'),
        ].map((dateSent, i) => ({
            id: `old-${i}`,
            dateSent,
            direction: ENUM_MESSAGE_DIRECTION.INBOUND,
        }));
        const base = input();

        await service.consider(
            input({
                followupHour: null,
                messages: [...earlier, ...base.messages],
                signals: [{ ...askedPrice, message_index: 2 }],
            })
        );

        // 15:00 local is 08:00 UTC: 270 minutes after 03:30 UTC.
        expect(followupService.schedule).toHaveBeenCalledWith(
            expect.anything(),
            { delayMinutes: 270 }
        );
    });

    it('keeps the classifier going when scheduling fails', async () => {
        const { service, followupService } = setup();
        followupService.schedule.mockRejectedValue(new Error('too many'));

        await expect(service.consider(input())).resolves.toBeNull();
    });
});

// pickNudgeTime: when the nudge goes out.
// Saigon is UTC+7: 13:00 UTC is 20:00 local.
const zone = 'Asia/Ho_Chi_Minh';
const at = (iso: string) => new Date(iso);
const base = {
    zone,
    agentZone: zone,
    windowHours: 24,
    preferredHour: null,
    usualHour: null,
    openingHours: undefined,
};

describe('pickNudgeTime', () => {
    // Last message 10:00 local, classifier runs 30 minutes later.
    const lastInboundAt = at('2026-12-08T03:00:00Z');
    const now = at('2026-12-08T03:30:00Z');

    it('nudges at the hour the customer named', () => {
        expect(
            pickNudgeTime({ ...base, now, lastInboundAt, preferredHour: 20 })
        ).toEqual(at('2026-12-08T13:00:00Z'));
    });

    it('falls back to the hour the customer usually writes, then 20:00', () => {
        expect(
            pickNudgeTime({ ...base, now, lastInboundAt, usualHour: 15 })
        ).toEqual(at('2026-12-08T08:00:00Z'));
        expect(pickNudgeTime({ ...base, now, lastInboundAt })).toEqual(
            at('2026-12-08T13:00:00Z')
        );
    });

    it('waits at least two hours after the last message', () => {
        // Named 11:00, but the last message was at 10:00.
        expect(
            pickNudgeTime({ ...base, now, lastInboundAt, preferredHour: 11 })
        ).toEqual(at('2026-12-08T05:00:00Z'));
    });

    it('stays inside the free message window', () => {
        // Last message 22:00 local: the window closes 21:00 local next day.
        const late = at('2026-12-08T15:00:00Z');
        const picked = pickNudgeTime({
            ...base,
            now: at('2026-12-08T15:30:00Z'),
            lastInboundAt: late,
            preferredHour: 20,
        });
        expect(picked!.getTime()).toBeLessThanOrEqual(
            late.getTime() + 23 * 3_600_000
        );
        // "Tối" said at 22:00 means tomorrow evening, still in the window.
        expect(picked).toEqual(at('2026-12-09T13:00:00Z'));
    });

    it('never messages at night when the shop has no opening hours', () => {
        expect(
            pickNudgeTime({ ...base, now, lastInboundAt, preferredHour: 23 })
        ).toEqual(at('2026-12-08T13:45:00Z'));
    });

    it('keeps the 08:00-21:00 fallback on the shop clock', () => {
        // Customer in London, shop in Saigon: 23:00 London is 06:00 Saigon.
        const picked = pickNudgeTime({
            ...base,
            zone: 'Europe/London',
            now,
            lastInboundAt,
            preferredHour: 23,
        });
        const shopHour = new Date(picked!.getTime() + 7 * 3_600_000)
            .toISOString()
            .slice(11, 13);
        expect(Number(shopHour)).toBeGreaterThanOrEqual(8);
        expect(Number(shopHour)).toBeLessThan(21);
    });

    it('moves the nudge into opening hours', () => {
        // Tuesday 2026-12-08: open 08:00-17:00 only.
        const openingHours = { tue: [{ open: '08:00', close: '17:00' }] };
        expect(
            pickNudgeTime({
                ...base,
                now,
                lastInboundAt,
                preferredHour: 20,
                openingHours,
            })
        ).toEqual(at('2026-12-08T09:45:00Z'));
    });

    it('gives up when no allowed time fits the window', () => {
        const openingHours = { sun: [{ open: '08:00', close: '17:00' }] };
        expect(
            pickNudgeTime({ ...base, now, lastInboundAt, openingHours })
        ).toBeNull();
    });

    it('caps a channel with no limit at one day', () => {
        const picked = pickNudgeTime({
            ...base,
            now,
            lastInboundAt,
            windowHours: null,
            preferredHour: 9,
        });
        // 09:00 tomorrow is 23 hours after the last message.
        expect(picked).toEqual(at('2026-12-09T02:00:00Z'));
    });
});
