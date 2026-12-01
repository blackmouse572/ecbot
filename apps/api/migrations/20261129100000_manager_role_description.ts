import { Migration } from '@mikro-orm/migrations';

// #658 Q8 (WS-C19): the built-in Manager role can invite members and manage
// usage, so its description says so. Only rows still carrying the old text are
// updated; a workspace that renamed or re-described its own role keeps it.
const OLD_DESCRIPTION =
    'Runs the workspace day to day. Everything except channels, roles, invitations and billing.';
const NEW_DESCRIPTION =
    'Runs the workspace day to day: invites members, and manages customers, conversations, agents, marketing and usage. Everything except channels, roles and billing.';

export class Migration20261129100000_manager_role_description extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `update "roles"
                set "description" = '${NEW_DESCRIPTION}'
              where "type" = 'WORKSPACE_MEMBER'
                and "name" = 'Manager'
                and "workspace_id" is not null
                and "description" = '${OLD_DESCRIPTION}';`
        );
    }

    override async down(): Promise<void> {
        this.addSql(
            `update "roles"
                set "description" = '${OLD_DESCRIPTION}'
              where "type" = 'WORKSPACE_MEMBER'
                and "name" = 'Manager'
                and "workspace_id" is not null
                and "description" = '${NEW_DESCRIPTION}';`
        );
    }
}
