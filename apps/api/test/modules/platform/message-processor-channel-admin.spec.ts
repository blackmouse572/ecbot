import { MessageProcessorService } from '../../../src/modules/platform/services/message-processor.service';
import { PlatformWebhookEvent } from '../../../src/modules/platform/interfaces/platform-adapter.interface';

// A Telegram bot made an admin of a channel (or losing that) changes where it
// can post Bài đăng. No customer, conversation or reply is involved.
describe('MessageProcessorService channel_admin', () => {
    it('records the channel on the bot and does nothing else', async () => {
        const accountService = { findOne: jest.fn() };
        const dedupe = { claim: jest.fn() };
        // Only the account lookup and the dedupe claim matter here: neither
        // may run for a channel change.
        const unused = {} as any;
        const processor = new MessageProcessorService(
            accountService as any,
            unused,
            unused,
            unused,
            unused,
            unused,
            unused,
            unused,
            unused,
            unused,
            dedupe as any,
            unused,
            unused,
            {
                get: jest.fn().mockResolvedValue(undefined),
                remember: jest.fn(),
            } as any
        );
        const telegramChannels = { record: jest.fn() };
        processor['telegramChannels'] = telegramChannels as any;

        const event: PlatformWebhookEvent = {
            kind: 'channel_admin',
            accountKey: '777',
            senderId: '5',
            recipientId: '-1001',
            externalMessageId: 'my_chat_member:77',
            timestamp: new Date(1_700_000_000_000),
            raw: {},
            channel: { id: '-1001', title: 'Lumi', canPost: true },
        };
        await processor.process(event);

        expect(telegramChannels.record).toHaveBeenCalledWith(
            '777',
            { id: '-1001', title: 'Lumi', canPost: true },
            new Date(1_700_000_000_000)
        );
        expect(accountService.findOne).not.toHaveBeenCalled();
        expect(dedupe.claim).not.toHaveBeenCalled();
    });
});
