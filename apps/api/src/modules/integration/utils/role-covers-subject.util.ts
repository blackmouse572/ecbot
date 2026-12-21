import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';

/** The parts of a role that decide what its holder can reach. */
export interface IRoleCoverage {
    isActive?: boolean;
    type?: ENUM_POLICY_ROLE_TYPE;
    permissions?: {
        subject: ENUM_POLICY_SUBJECT;
        action?: ENUM_POLICY_ACTION[];
    }[];
}

/**
 * Whether an active role covers a subject; the owner role covers them all.
 * Same check as `canSeeConversations` and `canSeeOrders`.
 */
export function roleCoversSubject(
    role: IRoleCoverage | null | undefined,
    subject: ENUM_POLICY_SUBJECT
): boolean {
    if (!role || role.isActive === false) return false;

    if (role.type === ENUM_POLICY_ROLE_TYPE.WORKSPACE_OWNER) return true;

    return (role.permissions ?? []).some(p => p.subject === subject);
}
