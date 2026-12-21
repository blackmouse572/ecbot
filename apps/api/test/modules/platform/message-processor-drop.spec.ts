import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { MessageProcessorService } from '../../../src/modules/platform/services/message-processor.service';
import { PlatformWebhookEvent } from '../../../src/modules/platform/interfaces/platform-adapter.interface';
import {
    ENUM_INBOUND_DROP,
    ENUM_INBOUND_SKIP,
} from '../../../src/modules/platform/constants/inbound-drop.constant';
import { logInboundSkip } from '../../../src/modules/platform/utils/inbound-skip.util';
import { InboundDropReporterService } from '../../../src/modules/platform/services/inbound-drop-reporter.service';
import { HandoffBriefService } from '../../../src/modules/conversation/services/handoff-brief.service';

jest.mock('../../../src/common/utils/fetch-as-base64.util', () => ({
    fetchAsBase64: jest.fn(async (url: string) => `base64:${url}`),
}));
jest.mock('../../../src/modules/platform/utils/inbound-skip.util', () => ({
    logInboundSkip: jest.fn(),
}));

const drops = { report: jest.fn() };
const briefs = { queue: jest.fn().mockResolvedValue(undefined) };

describe('MessageProcessorService, drops and skips', () => {
    let processor: MessageProcessorService;

    const accountService = { findOne: jest.fn() };
    const conversationService = {
        findOrCreate: jest.fn(),
        updateSenderProfile: jest.fn(),
        touchLastMessage: jest.fn(),
        reopenIfResolved: jest.fn().mockResolvedValue(undefined),
        updateStatus: jest.fn(),
        detectHandoffKeywords: jest.fn(() => false),
        triggerHandoff: jest.fn(),
    };
    const messageRepository = {
        upsertByExternalId: jest.fn(),
    };
    const registry = {
        get: jest.fn(() => ({
            fetchSenderProfile: jest.fn(),
            markRead: jest.fn(),
        })),
    };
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
    const dedupe = { claim: jest.fn(), release: jest.fn() };

    const baseEvent: PlatformWebhookEvent = {
        kind: 'message',
        accountKey: 'page-external-1',
        senderId: 'sender-fb-1',
        recipientId: 'page-external-1',
        text: 'Hello',
        externalMessageId: 'msg-1',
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
        },
    };

    const conversationFixture = {
        id: 'conv-1',
        status: 'OPEN',
        botEnabled: true,
        senderProfileFetchedAt: new Date(),
    };

    beforeEach(() => {
        jest.clearAllMocks();
        const mockModuleRef = {
            get: jest.fn((token: unknown) =>
                token === InboundDropReporterService
                    ? drops
                    : token === HandoffBriefService
                      ? briefs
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
    });

    beforeEach(() => dedupe.claim.mockResolvedValue(true));

    it('reports a message for a page with no linked account', async () => {
        accountService.findOne.mockResolvedValue(null);

        await processor.process(baseEvent);

        expect(drops.report).toHaveBeenCalledWith(
            expect.objectContaining({
                reason: ENUM_INBOUND_DROP.NO_ACCOUNT,
                platform: 'unknown',
                accountKey: 'page-external-1',
                externalMessageId: 'msg-1',
            })
        );
    });

    it('reports a reaction for a page with no linked account', async () => {
        accountService.findOne.mockResolvedValue(null);

        await processor.process({
            ...baseEvent,
            kind: 'reaction',
            reaction: { emoji: '❤', messageId: 'm_0', action: 'react' },
        });

        expect(drops.report).toHaveBeenCalledWith(
            expect.objectContaining({
                reason: ENUM_INBOUND_DROP.NO_ACCOUNT,
                accountKey: 'page-external-1',
            })
        );
    });

    it('logs a skip when the channel has no agent', async () => {
        accountService.findOne.mockResolvedValue({
            ...accountFixture,
            chatbot: null,
        });

        await processor.process(baseEvent);

        expect(logInboundSkip).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                reason: ENUM_INBOUND_SKIP.NO_AGENT,
                platform: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                accountId: 'account-1',
                externalMessageId: 'msg-1',
            })
        );
        expect(drops.report).not.toHaveBeenCalled();
    });

    it('logs a skip when the bot is off for the conversation', async () => {
        conversationService.findOrCreate.mockResolvedValue({
            ...conversationFixture,
            botEnabled: false,
        });

        await processor.process(baseEvent);

        expect(logInboundSkip).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                reason: ENUM_INBOUND_SKIP.BOT_DISABLED,
                conversationId: 'conv-1',
                workspaceId: 'workspace-1',
                externalMessageId: 'msg-1',
            })
        );
    });

    it('refreshes the staff brief when a customer writes while waiting for staff', async () => {
        conversationService.findOrCreate.mockResolvedValue({
            ...conversationFixture,
            botEnabled: false,
            handoffAt: new Date(),
        });

        await processor.process(baseEvent);

        expect(briefs.queue).toHaveBeenCalledWith('conv-1', expect.any(String));
    });

    it('writes no brief when staff simply took the chat over', async () => {
        conversationService.findOrCreate.mockResolvedValue({
            ...conversationFixture,
            botEnabled: false,
        });

        await processor.process(baseEvent);

        expect(briefs.queue).not.toHaveBeenCalled();
    });

    it('logs a skip when the agent is turned off', async () => {
        accountService.findOne.mockResolvedValue({
            ...accountFixture,
            chatbot: {
                ...accountFixture.chatbot,
                status: 'inactive',
                workspace: { id: 'workspace-1', status: 'ACTIVE' },
            },
        });

        await processor.process(baseEvent);

        expect(logInboundSkip).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                reason: ENUM_INBOUND_SKIP.AGENT_SILENCED,
                conversationId: 'conv-1',
            })
        );
    });

    it('logs a skip and stores the message when replies are paused on the channel', async () => {
        accountService.findOne.mockResolvedValue({
            ...accountFixture,
            repliesPaused: true,
        });

        await processor.process(baseEvent);

        expect(messageRepository.upsertByExternalId).toHaveBeenCalled();
        expect(logInboundSkip).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                reason: ENUM_INBOUND_SKIP.REPLIES_PAUSED,
                accountId: 'account-1',
                conversationId: 'conv-1',
            })
        );
        expect(messageDebounceService.schedule).not.toHaveBeenCalled();
    });

    it('stores but never answers a message the platform gave no way to answer', async () => {
        accountService.findOne.mockResolvedValue(accountFixture);

        await processor.process({ ...baseEvent, unanswerable: true });

        expect(messageRepository.upsertByExternalId).toHaveBeenCalled();
        expect(logInboundSkip).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                reason: ENUM_INBOUND_SKIP.NO_REPLY_PATH,
                conversationId: 'conv-1',
            })
        );
        expect(messageDebounceService.schedule).not.toHaveBeenCalled();
    });

    describe('a deleted account', () => {
        const deletedAccount = {
            ...accountFixture,
            deletedAt: new Date('2026-12-06T11:46:18Z'),
        };

        beforeEach(() =>
            accountService.findOne.mockResolvedValue(deletedAccount)
        );

        it('skips a message: no conversation, no reply, no drop report', async () => {
            await processor.process(baseEvent);

            expect(conversationService.findOrCreate).not.toHaveBeenCalled();
            expect(messageDebounceService.schedule).not.toHaveBeenCalled();
            expect(drops.report).not.toHaveBeenCalled();
            expect(logInboundSkip).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({
                    reason: ENUM_INBOUND_SKIP.ACCOUNT_DELETED,
                    platform: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                    accountId: 'account-1',
                    externalMessageId: 'msg-1',
                })
            );
        });

        // The guard only works because the lookup still finds deleted rows.
        // Filtering them out (deletedAt: null) would turn every event of a
        // deleted account into a NO_ACCOUNT drop in Sentry.
        it('looks the account up without filtering out deleted rows', async () => {
            await processor.process(baseEvent);

            expect(accountService.findOne).toHaveBeenCalledWith(
                { externalId: 'page-external-1' },
                expect.anything()
            );
        });

        it('skips an echo from another app, even with no agent linked', async () => {
            accountService.findOne.mockResolvedValue({
                ...deletedAccount,
                chatbot: null,
            });

            await processor.process({
                ...baseEvent,
                kind: 'echo',
                text: 'sent from another app',
                externalMessageId: 'm_echo_1',
            });

            expect(conversationService.findOrCreate).not.toHaveBeenCalled();
            expect(messageRepository.upsertByExternalId).not.toHaveBeenCalled();
            expect(logInboundSkip).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({
                    reason: ENUM_INBOUND_SKIP.ACCOUNT_DELETED,
                    externalMessageId: 'm_echo_1',
                })
            );
        });

        it('skips a reaction, logged under the reaction event id', async () => {
            await processor.process({
                ...baseEvent,
                kind: 'reaction',
                externalMessageId: 'reaction-1',
                reaction: { emoji: '❤', messageId: 'm_0', action: 'react' },
            });

            expect(conversationService.findOrCreate).not.toHaveBeenCalled();
            expect(drops.report).not.toHaveBeenCalled();
            expect(logInboundSkip).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({
                    reason: ENUM_INBOUND_SKIP.ACCOUNT_DELETED,
                    externalMessageId: 'reaction-1',
                })
            );
        });

        it('skips any account type, not only Facebook Pages', async () => {
            accountService.findOne.mockResolvedValue({
                ...deletedAccount,
                type: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
            });

            await processor.process(baseEvent);

            expect(conversationService.findOrCreate).not.toHaveBeenCalled();
            expect(logInboundSkip).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({
                    reason: ENUM_INBOUND_SKIP.ACCOUNT_DELETED,
                    platform: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
                })
            );
        });
    });
});
