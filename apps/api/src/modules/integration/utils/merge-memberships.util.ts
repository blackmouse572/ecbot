import { ENUM_POLICY_ROLE_TYPE } from '@app/modules/policy/enums/policy.enum';
import { IEventReaderMember } from './can-read-event.util';

/**
 * One person's member rows in a workspace as a single member for
 * `canReadEvent`. A person holds one row per role and can do what all their
 * active roles allow together, as in `assertWorkspaceMemberPolicy`. Null when
 * no active row has an active role.
 */
export function mergeMemberships(
    rows: IEventReaderMember[]
): IEventReaderMember | null {
    const roles = rows.flatMap(({ isActive, role }) =>
        isActive && role && role.isActive !== false ? [role] : []
    );

    if (roles.length === 0) return null;

    const isOwner = roles.some(
        ({ type }) => type === ENUM_POLICY_ROLE_TYPE.WORKSPACE_OWNER
    );

    return {
        isActive: true,
        role: {
            isActive: true,
            type: isOwner
                ? ENUM_POLICY_ROLE_TYPE.WORKSPACE_OWNER
                : ENUM_POLICY_ROLE_TYPE.WORKSPACE_MEMBER,
            permissions: roles.flatMap(({ permissions }) => permissions ?? []),
        },
    };
}
