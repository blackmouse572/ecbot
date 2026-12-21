import { ENUM_POLICY_SUBJECT } from '../../../src/modules/policy/enums/policy.enum';
import {
    ALLOWED_ADMIN_WORKSPACE_POLICY_SUBJECT,
    ALLOWED_WORKSPACE_POLICY_SUBJECT,
} from '../../../src/modules/role/constants/role.list.constant';
import { WORKSPACE_DEFAULT_MEMBER_ROLES } from '../../../src/modules/workspace/constants/workspace.constant';

describe('INTEGRATION permission subject', () => {
    const subjects = (name: string) =>
        WORKSPACE_DEFAULT_MEMBER_ROLES.find(
            r => r.name === name
        )!.permissions.map(p => p.subject);

    it('gives INTEGRATION to Manager and not to Developer', () => {
        expect(subjects('Manager')).toContain(ENUM_POLICY_SUBJECT.INTEGRATION);
        expect(subjects('Developer')).not.toContain(
            ENUM_POLICY_SUBJECT.INTEGRATION
        );
    });

    it('offers INTEGRATION to owners and to workspace admin roles', () => {
        expect(ALLOWED_WORKSPACE_POLICY_SUBJECT).toContain(
            ENUM_POLICY_SUBJECT.INTEGRATION
        );
        expect(ALLOWED_ADMIN_WORKSPACE_POLICY_SUBJECT).toContain(
            ENUM_POLICY_SUBJECT.INTEGRATION
        );
    });
});
