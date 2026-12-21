import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { IRoleCoverage } from './role-covers-subject.util';

const MANAGING_ACTIONS = [ENUM_POLICY_ACTION.MANAGE, ENUM_POLICY_ACTION.UPDATE];

/**
 * Whether an active role may connect and fix integrations. They are workspace
 * settings, so it takes the right to change those; viewing is not enough.
 */
export function canManageIntegrations(
    role: IRoleCoverage | null | undefined
): boolean {
    if (!role || role.isActive === false) return false;

    if (role.type === ENUM_POLICY_ROLE_TYPE.WORKSPACE_OWNER) return true;

    return (role.permissions ?? []).some(
        ({ subject, action }) =>
            subject === ENUM_POLICY_SUBJECT.WORKSPACE &&
            MANAGING_ACTIONS.some(allowed => action?.includes(allowed))
    );
}
