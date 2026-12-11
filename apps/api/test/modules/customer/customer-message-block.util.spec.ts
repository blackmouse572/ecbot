import { ENUM_CUSTOMER_MARKETING_PERMISSION as P } from '@app/modules/customer/enums/customer-marketing.enum';
import { ENUM_CUSTOMER_MESSAGE_BLOCK as B } from '@app/modules/customer/enums/customer-message-block.enum';
import { customerMessageBlock } from '@app/modules/customer/utils/customer-message-block.util';

const now = new Date('2026-12-11T09:00:00Z');
const state = (permission: P, hostile = false, permissionUntil?: Date) => ({
    permission,
    hostile,
    permissionUntil: permissionUntil ?? null,
});

describe('customerMessageBlock', () => {
    it('lets anything through for a customer with no marketing state', () => {
        expect(customerMessageBlock(null, true, now)).toBeNull();
    });

    it.each([true, false])(
        'stops every message after "dừng" (offer: %s)',
        isOffer => {
            expect(
                customerMessageBlock(state(P.STOPPED, true), isOffer, now)
            ).toBe(B.STOPPED);
        }
    );

    it('stops every message while marked Khó chịu', () => {
        expect(customerMessageBlock(state(P.GRANTED, true), false, now)).toBe(
            B.HOSTILE
        );
    });

    it('pauses offers, not a follow-up the customer agreed to', () => {
        const paused = state(P.PAUSED, false, new Date('2026-12-20'));
        expect(customerMessageBlock(paused, true, now)).toBe(B.PAUSED);
        expect(customerMessageBlock(paused, false, now)).toBeNull();
    });

    it('lets offers through once the pause has ended', () => {
        const ended = state(P.PAUSED, false, new Date('2026-12-01'));
        expect(customerMessageBlock(ended, true, now)).toBeNull();
    });
});
