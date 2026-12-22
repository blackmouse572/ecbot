import { IConversationReaderMember } from '@app/modules/conversation/utils/conversation-readers.util';
import {
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';

/**
 * Whether a member's role lets them see orders: the owner always can, a
 * member when an active role covers ORDER. Who hears about a new order.
 */
export function canSeeOrders(member: IConversationReaderMember): boolean {
    const role = member.role;
    if (!role || role.isActive === false) return false;
    if (role.type === ENUM_POLICY_ROLE_TYPE.WORKSPACE_OWNER) return true;
    return (role.permissions ?? []).some(
        p => p.subject === ENUM_POLICY_SUBJECT.ORDER
    );
}
