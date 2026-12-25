import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { MessageProcessorService } from '../../../src/modules/platform/services/message-processor.service';
import { PlatformWebhookEvent } from '../../../src/modules/platform/interfaces/platform-adapter.interface';

jest.mock('../../../src/common/utils/fetch-as-base64.util', () => ({
    fetchAsBase64: jest.fn(async (url: string) => `base64:${url}`),
}));

import { HandoffIntentService } from '../../../src/modules/platform/services/handoff-intent.service';
import { ReplyGenerationService } from '../../../src/modules/platform/services/reply-generation.service';
import { CustomerMarketingService } from '../../../src/modules/customer/services/customer-marketing.service';
import { CustomerArrivalService } from '../../../src/modules/customer/services/customer-arrival.service';
import { ENUM_CUSTOMER_ARRIVAL_KIND } from '../../../src/modules/customer/enums/customer-arrival.enum';

// Khách đến từ: where the customer came from is recorded; a link code is only
// a label (no greeting, no reopening).
describe('MessageProcessorService arrival', () => {
    let processor: MessageProcessorService;

    const accountService = { findOne: jest.fn() };
    const conversationService = {
        findOrCreate: jest.fn(),
        updateSenderProfile: jest.fn(),
        touchLastMessage: jest.fn(),
        reopenIfResolved: jest.fn().mockResolvedValue(undefined),
        updateStatus: jest.fn(),
        detectHandoffKeywords: jest.fn(
            (): { keyword: string; source: string } | null => ({
                keyword: 'staff',
                source: 'default',
            })
        ),
        triggerHandoff: jest.fn(),
    };
    const messageRepository = {
        upsertByExternalId: jest.fn(),
    };
    const adapter = {
        fetchSenderProfile: jest.fn(),
        markRead: jest.fn(),
        startTyping: jest.fn().mockResolvedValue(undefined),
    };
    const registry = { get: jest.fn(() => adapter) };
    const customerService = {
        resolveContactPoint: jest.fn(),
        updateContactPointProfile: jest.fn(),
        fillCustomerNameIfEmpty: jest.fn(),
    };
    const customerTagClassifierService = {
        scheduleAfterMessage: jest.fn().mockResolvedValue(undefined),
    };
    const messageDebounceService = {
        schedule: jest.fn().mockResolvedValue(undefined),
    };
    const chatbotAIService = {
        deleteSession: jest.fn().mockResolvedValue(undefined),
    };
    const lease = {
        bump: jest.fn().mockResolvedValue(1),
        current: jest.fn().mockResolvedValue(0),
        isCurrent: jest.fn().mockResolvedValue(true),
    };
    const dedupe = {
        claim: jest.fn().mockResolvedValue(true),
        release: jest.fn(),
    };
    const replyGeneration = {
        sendHandoffReply: jest.fn(),
        sendOptOutReply: jest.fn(),
    };
    const customerMarketing = { recordInbound: jest.fn() };
    const arrivals = { record: jest.fn() };
    const handoffIntent = { wantsPerson: jest.fn() };

    const baseEvent: PlatformWebhookEvent = {
        kind: 'message',
        accountKey: 'page-external-1',
        senderId: 'sender-fb-1',
        recipientId: 'page-external-1',
        text: '/start',
        externalMessageId: 'msg-1',
        referral: { code: 'to-roi-tet', source: 'link' },
        timestamp: new Date('2026-06-15T12:00:00Z'),
        raw: {},
    };

    const accountFixture = {
        id: 'account-1',
        externalId: 'page-external-1',
        type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
        chatbot: {
            id: 'chatbot-1',
            workspace: { id: 'workspace-1' },
            handoffKeywords: [],
            autoRead: false,
            typingIndicator: true,
            primaryLanguage: 'vi',
        },
    };

    const conversationFixture = {
        id: 'conv-1',
        createdAt: new Date('2026-06-15T12:00:00Z'),
        status: 'OPEN',
        botEnabled: true,
        senderProfileFetchedAt: new Date(),
    };

    beforeEach(() => {
        jest.clearAllMocks();
        const mockModuleRef = {
            get: jest.fn((token: unknown) =>
                token === ReplyGenerationService
                    ? replyGeneration
                    : token === HandoffIntentService
                      ? handoffIntent
                      : token === CustomerMarketingService
                        ? customerMarketing
                        : token === CustomerArrivalService
                          ? arrivals
                          : conversationService
            ),
        };
        processor = new MessageProcessorService(
            accountService as any,
            messageRepository as any,
            registry as any,
            customerService as any,
            customerTagClassifierService as any,
            messageDebounceService as any,
            {
                dispatch: jest.fn().mockResolvedValue(false),
                register: jest.fn(),
            } as any,
            mockModuleRef as any,
            chatbotAIService as any,
            lease as any,
            dedupe as any,
            {} as any,
            { scheduleCheck: jest.fn().mockResolvedValue(undefined) } as any
        );
        processor.onModuleInit();

        accountService.findOne.mockResolvedValue(accountFixture);
        customerService.resolveContactPoint.mockResolvedValue({
            contactPoint: { id: 'cp-1' },
            customerId: 'cust-1',
        });
        conversationService.findOrCreate.mockResolvedValue(conversationFixture);
        conversationService.detectHandoffKeywords.mockReturnValue(null);
        customerMarketing.recordInbound.mockResolvedValue({ optedOut: false });
        messageRepository.upsertByExternalId.mockResolvedValue({ id: 'm-1' });
    });

    it('lets the agent answer a message that came with a link code', async () => {
        await processor.process(baseEvent);

        expect(messageDebounceService.schedule).toHaveBeenCalled();
    });

    it('records a chat reopened through a link code, without reopening or answering it', async () => {
        await processor.process({
            ...baseEvent,
            kind: 'referral',
            text: undefined,
            externalMessageId: 'referral:sender-fb-1:1',
        });

        expect(messageRepository.upsertByExternalId).not.toHaveBeenCalled();
        expect(arrivals.record).toHaveBeenCalledWith(
            expect.objectContaining({
                messageId: undefined,
                signal: expect.objectContaining({
                    kind: ENUM_CUSTOMER_ARRIVAL_KIND.LINK,
                    key: 'to-roi-tet',
                }),
            })
        );
        expect(conversationService.reopenIfResolved).not.toHaveBeenCalled();
        expect(customerMarketing.recordInbound).not.toHaveBeenCalled();
        expect(messageDebounceService.schedule).not.toHaveBeenCalled();
    });

    it('records where the customer came from with the message that said so', async () => {
        await processor.process({ ...baseEvent, text: 'hi' });

        expect(arrivals.record).toHaveBeenCalledWith({
            workspaceId: 'workspace-1',
            conversationId: 'conv-1',
            accountId: 'account-1',
            messageId: 'm-1',
            signal: {
                kind: ENUM_CUSTOMER_ARRIVAL_KIND.LINK,
                key: 'to-roi-tet',
                label: 'to-roi-tet',
            },
            conversationCreatedAt: conversationFixture.createdAt,
        });
    });

    it('records an ad tapped on an existing chat, without reopening it', async () => {
        await processor.process({
            ...baseEvent,
            kind: 'referral',
            text: undefined,
            externalMessageId: 'referral:sender-fb-1:2',
            referral: {
                source: 'ad',
                adId: '6045',
                ad: { title: 'Hộp quà Tết 2027' },
            },
        });

        expect(arrivals.record).toHaveBeenCalledWith(
            expect.objectContaining({
                messageId: undefined,
                signal: expect.objectContaining({
                    kind: ENUM_CUSTOMER_ARRIVAL_KIND.AD,
                    key: '6045',
                    label: 'Hộp quà Tết 2027',
                }),
            })
        );
        expect(conversationService.reopenIfResolved).not.toHaveBeenCalled();
        expect(customerMarketing.recordInbound).not.toHaveBeenCalled();
        expect(messageDebounceService.schedule).not.toHaveBeenCalled();
    });

    it('answers normally when recording the arrival fails', async () => {
        arrivals.record.mockRejectedValueOnce(new Error('db down'));

        await processor.process({
            ...baseEvent,
            text: 'hộp quà giá bao nhiêu',
        });

        expect(messageDebounceService.schedule).toHaveBeenCalled();
    });
});
