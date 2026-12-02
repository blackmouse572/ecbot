import { ENUM_CUSTOMER_JOURNEY_STAGE } from '@app/modules/customer/enums/customer-marketing.enum';
import { customerTagIdsFromQuery } from '@app/modules/customer/utils/customer-tag-list-filter.util';
import { IConversationCustomerFilter } from '../interfaces/conversation.interface';

/**
 * The conversations list's `stage` and `tag` query fragments. `tag` is a
 * comma list of tag ids, passed raw by the equal pipe; anything else is 400.
 */
export function conversationCustomerFilterFromQuery(
    stage?: Record<string, any>,
    tag?: Record<string, any>
): IConversationCustomerFilter {
    const stages: ENUM_CUSTOMER_JOURNEY_STAGE[] | undefined = stage?.stage?.$in;
    const tagIds = customerTagIdsFromQuery(tag);
    return tagIds ? { stages, tagIds } : { stages };
}
