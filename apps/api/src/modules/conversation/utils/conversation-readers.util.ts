import {
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';

/** The parts of a member row that decide whether they can read conversations. */
export interface IConversationReaderMember {
    role?: {
        isActive?: boolean;
        type?: ENUM_POLICY_ROLE_TYPE;
        permissions?: { subject: ENUM_POLICY_SUBJECT }[];
    } | null;
}

/**
 * Whether a member's role lets them see conversations at all: the owner
 * always can, a member when an active role covers CONVERSATION. Used wherever
 * a conversation event reaches the team — handoff emails and in-app alerts
 * (#CONV-C17).
 */
export function canSeeConversations(
    member: IConversationReaderMember
): boolean {
    const role = member.role;
    if (!role || role.isActive === false) return false;
    if (role.type === ENUM_POLICY_ROLE_TYPE.WORKSPACE_OWNER) return true;
    return (role.permissions ?? []).some(
        p => p.subject === ENUM_POLICY_SUBJECT.CONVERSATION
    );
}
