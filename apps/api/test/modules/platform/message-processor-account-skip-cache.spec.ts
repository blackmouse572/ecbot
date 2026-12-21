import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { MessageProcessorService } from '../../../src/modules/platform/services/message-processor.service';
import { PlatformWebhookEvent } from '../../../src/modules/platform/interfaces/platform-adapter.interface';
import { ENUM_INBOUND_SKIP } from '../../../src/modules/platform/constants/inbound-drop.constant';
import { logInboundSkip } from '../../../src/modules/platform/utils/inbound-skip.util';

jest.mock('../../../src/modules/platform/utils/inbound-skip.util', () => ({
    logInboundSkip: jest.fn(),
}));

// A busy Page connected with no agent sent ~4,000 events a day, and the
// lookup for each one kept the database awake around the clock. A channel
// that only gets skipped is remembered, so its events skip without a query.
describe('MessageProcessorService, remembered skipped channels', () => {
    const accountService = { findOne: jest.fn() };
    const conversationService = {
        findBySender: jest.fn(),
        recordCustomerReceipt: jest.fn(),
    };
    const accountSkips = {
        get: jest.fn(),
        remember: jest.fn(),
    };
    let processor: MessageProcessorService;

    const message: PlatformWebhookEvent = {
        kind: 'message',
        accountKey: 'page-1',
        senderId: 'sender-1',
        recipientId: 'page-1',
        text: 'Hello',
        externalMessageId: 'msg-1',
        timestamp: new Date('2026-12-21T05:00:00Z'),
        raw: {},
    };

    const noAgent = {
        id: 'account-1',
        type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
        chatbot: null,
    };

    beforeEach(() => {
        jest.clearAllMocks();
        accountSkips.get.mockResolvedValue(undefined);
        processor = new MessageProcessorService(
            accountService as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            { get: jest.fn(() => conversationService) } as any,
            {} as any,
            {} as any,
            { claim: jest.fn().mockResolvedValue(true) } as any,
            {} as any,
            {} as any,
            accountSkips as any
        );
        processor.onModuleInit();
    });

    it('remembers a channel with no agent after looking it up', async () => {
        accountService.findOne.mockResolvedValue(noAgent);

        await processor.process(message);

        expect(accountSkips.remember).toHaveBeenCalledWith('page-1', noAgent);
    });

    it('remembers a deleted channel', async () => {
        const deleted = {
            ...noAgent,
            chatbot: { id: 'chatbot-1' },
            deletedAt: new Date(),
        };
        accountService.findOne.mockResolvedValue(deleted);

        await processor.process(message);

        expect(accountSkips.remember).toHaveBeenCalledWith('page-1', deleted);
    });

    it('does not remember a channel with an agent', async () => {
        accountService.findOne.mockResolvedValue({
            ...noAgent,
            chatbot: { id: 'chatbot-1', workspace: { id: 'w-1' } },
        });

        await processor.process({ ...message, kind: 'read', receipt: {} });

        expect(accountSkips.remember).not.toHaveBeenCalled();
    });

    it('skips a remembered channel without a database lookup, and still logs it', async () => {
        accountSkips.get.mockResolvedValue(noAgent);

        await processor.process(message);

        expect(accountService.findOne).not.toHaveBeenCalled();
        expect(logInboundSkip).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                reason: ENUM_INBOUND_SKIP.NO_AGENT,
                accountId: 'account-1',
                externalMessageId: 'msg-1',
            })
        );
    });

    it('skips receipts and echoes for a remembered channel without a lookup', async () => {
        accountSkips.get.mockResolvedValue(noAgent);

        await processor.process({ ...message, kind: 'read', receipt: {} });
        await processor.process({ ...message, kind: 'echo' });

        expect(accountService.findOne).not.toHaveBeenCalled();
        expect(conversationService.findBySender).not.toHaveBeenCalled();
    });
});
