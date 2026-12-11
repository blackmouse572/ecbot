import { ENUM_CUSTOMER_MARKETING_PERMISSION } from '../enums/customer-marketing.enum';
import { ENUM_CUSTOMER_MESSAGE_BLOCK } from '../enums/customer-message-block.enum';
import { CustomerMarketingStateEntity } from '../repository/entities/customer-marketing-state.entity';

/**
 * Why a message we start may not go to this customer, or null when it may.
 * The one rule for agent follow-ups, the price-asked nudge and offers:
 * "dừng" and Khó chịu block every one of them; Tạm ngưng blocks an offer
 * (a nudge counts as one) but not a follow-up the customer agreed to.
 */
export function customerMessageBlock(
    state: Pick<
        CustomerMarketingStateEntity,
        'permission' | 'permissionUntil' | 'hostile'
    > | null,
    isOffer: boolean,
    now: Date = new Date()
): ENUM_CUSTOMER_MESSAGE_BLOCK | null {
    if (!state) return null;
    if (state.permission === ENUM_CUSTOMER_MARKETING_PERMISSION.STOPPED) {
        return ENUM_CUSTOMER_MESSAGE_BLOCK.STOPPED;
    }
    if (state.hostile) return ENUM_CUSTOMER_MESSAGE_BLOCK.HOSTILE;
    if (
        isOffer &&
        state.permission === ENUM_CUSTOMER_MARKETING_PERMISSION.PAUSED &&
        (!state.permissionUntil || state.permissionUntil > now)
    ) {
        return ENUM_CUSTOMER_MESSAGE_BLOCK.PAUSED;
    }
    return null;
}
