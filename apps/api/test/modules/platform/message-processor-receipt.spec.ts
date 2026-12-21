import { MessageProcessorService } from '@app/modules/platform/services/message-processor.service';
import { PlatformWebhookEvent } from '@app/modules/platform/interfaces/platform-adapter.interface';

describe('MessageProcessorService receipt handling', () => {
    const account: any = {
        id: 'account-1',
        type: 'MESSENGER',
        chatbot: { id: 'chatbot-1', workspace: { id: 'workspace-1' } },
    };

    function makeService(found: any = account) {
        const svc = Object.create(MessageProcessorService.prototype) as any;
        svc.accountSkips = {
            get: jest.fn().mockResolvedValue(undefined),
            remember: jest.fn(),
        };
        svc.accountService = { findOne: jest.fn().mockResolvedValue(found) };
        svc.customerService = { resolveContactPoint: jest.fn() };
        svc.conversationService = {
            findOrCreate: jest.fn(),
            findBySender: jest.fn().mockResolvedValue({ id: 'conversation-1' }),
            recordCustomerReceipt: jest.fn(),
        };
        svc.logger = { debug: jest.fn(), warn: jest.fn(), log: jest.fn() };
        return svc;
    }

    const readEvent: PlatformWebhookEvent = {
        kind: 'read',
        accountKey: 'page-123',
        senderId: 'sender-1',
        recipientId: 'page-123',
        timestamp: new Date(),
        raw: {},
        receipt: { at: new Date('2026-12-08T10:00:00Z') },
    };

    it('records the receipt on the sender conversation', async () => {
        const svc = makeService();

        await svc.process(readEvent);

        expect(svc.conversationService.findBySender).toHaveBeenCalledWith(
            'chatbot-1',
            'account-1',
            'sender-1'
        );
        expect(
            svc.conversationService.recordCustomerReceipt
        ).toHaveBeenCalledWith('conversation-1', 'read', readEvent.receipt);
    });

    it('records a delivery as a delivery', async () => {
        const svc = makeService();

        await svc.process({
            ...readEvent,
            kind: 'delivery',
            receipt: { externalMessageIds: ['wamid.1'] },
        });

        expect(
            svc.conversationService.recordCustomerReceipt
        ).toHaveBeenCalledWith('conversation-1', 'delivery', {
            externalMessageIds: ['wamid.1'],
        });
    });

    it('never creates a conversation for a receipt', async () => {
        const svc = makeService();
        svc.conversationService.findBySender.mockResolvedValue(null);

        await svc.process(readEvent);

        expect(svc.conversationService.findOrCreate).not.toHaveBeenCalled();
        expect(
            svc.conversationService.recordCustomerReceipt
        ).not.toHaveBeenCalled();
    });

    it('skips a deleted channel quietly', async () => {
        const svc = makeService({ ...account, deletedAt: new Date() });

        await svc.process(readEvent);

        expect(svc.conversationService.findBySender).not.toHaveBeenCalled();
    });
});
