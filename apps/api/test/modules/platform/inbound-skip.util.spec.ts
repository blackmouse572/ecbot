import { Logger } from '@nestjs/common';
import {
    ENUM_INBOUND_SKIP,
    INBOUND_SKIP_EVENT,
} from '@app/modules/platform/constants/inbound-drop.constant';
import { logInboundSkip } from '@app/modules/platform/utils/inbound-skip.util';

describe('logInboundSkip', () => {
    it('logs a structured info line with the reason and ids', () => {
        const logger = { log: jest.fn() } as unknown as Logger;

        logInboundSkip(logger, {
            reason: ENUM_INBOUND_SKIP.BOT_DISABLED,
            platform: 'FACEBOOK_PAGE',
            conversationId: 'conv-1',
            externalMessageId: 'm_1',
        });

        expect(logger.log).toHaveBeenCalledWith(
            expect.objectContaining({
                event: INBOUND_SKIP_EVENT,
                reason: ENUM_INBOUND_SKIP.BOT_DISABLED,
                conversationId: 'conv-1',
                externalMessageId: 'm_1',
            }),
            expect.any(String)
        );
    });
});
