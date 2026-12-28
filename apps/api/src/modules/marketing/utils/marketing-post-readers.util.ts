import { IConversationReaderMember } from '@app/modules/conversation/utils/conversation-readers.util';
import {
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';

/**
 * Whether a member's role lets them see Tiếp thị: the owner always can, a
 * member when an active role covers MARKETING. Who hears about a failed post.
 */
export function canSeeMarketing(member: IConversationReaderMember): boolean {
    const role = member.role;
    if (!role || role.isActive === false) return false;
    if (role.type === ENUM_POLICY_ROLE_TYPE.WORKSPACE_OWNER) return true;
    return (role.permissions ?? []).some(
        p => p.subject === ENUM_POLICY_SUBJECT.MARKETING
    );
}
