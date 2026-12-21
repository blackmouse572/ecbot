import { Migration } from '@mikro-orm/migrations';

// Role permissions are stored on each role row, so the new INTEGRATION
// subject (connect Telegram or a webhook for alerts) only reaches roles
// created from now on. Grant it to the existing workspace owner roles
// (isWorkspaceOwnerRole checks that an owner role holds every workspace
// subject) and to the default "Manager" role of each workspace. Other member
// roles stay without it.
const TARGET = `(
    "type" = 'WORKSPACE_OWNER'
    or ("type" = 'WORKSPACE_MEMBER' and "name" = 'Manager' and "workspace_id" is not null)
)`;

const SUBJECTS_BEFORE = `'ACCOUNT', 'AUTH', 'API_KEY', 'COUNTRY', 'ROLE', 'USER', 'SESSION', 'ACTIVITY', 'DASHBOARD', 'UTILITIES', 'WORKSPACE', 'CHATBOT', 'ORDER', 'MEMBER', 'RAG', 'KNOWLEDGE_BASE', 'TOOL', 'CUSTOMER', 'CUSTOMER_DATA', 'CONTACT_POINT', 'CONVERSATION', 'MARKETING', 'INVITATION', 'CLIENT_CREDENTIAL', 'SKILL', 'WAITLIST', 'TOKEN_USAGE', 'PLAN'`;
// Same order as ENUM_POLICY_SUBJECT, or migration:check reports a change.
const SUBJECTS_AFTER = `'ACCOUNT', 'AUTH', 'API_KEY', 'COUNTRY', 'ROLE', 'USER', 'SESSION', 'ACTIVITY', 'DASHBOARD', 'UTILITIES', 'WORKSPACE', 'CHATBOT', 'ORDER', 'MEMBER', 'RAG', 'KNOWLEDGE_BASE', 'TOOL', 'CUSTOMER', 'CUSTOMER_DATA', 'CONTACT_POINT', 'CONVERSATION', 'MARKETING', 'INVITATION', 'CLIENT_CREDENTIAL', 'INTEGRATION', 'SKILL', 'WAITLIST', 'TOKEN_USAGE', 'PLAN'`;

export class Migration20261221090000_grant_integration_permission extends Migration {
    override async up(): Promise<void> {
        // Fail fast rather than queue behind long transactions on a busy table.
        this.addSql(`set local lock_timeout = '5s';`);
        // Keep the activity subject check in sync with ENUM_POLICY_SUBJECT.
        // NOT VALID: existing rows already pass, so skip the full-table scan.
        this.addSql(
            `alter table "activities" drop constraint if exists "activities_subject_check";`
        );
        this.addSql(
            `alter table "activities" add constraint "activities_subject_check" check("subject" in (${SUBJECTS_AFTER})) not valid;`
        );
        this.addSql(
            `update "roles"
             set "permissions" = "permissions" || '[{"subject":"INTEGRATION","action":["manage"]}]'::jsonb
             where ${TARGET}
               and not exists (
                   select 1 from jsonb_array_elements("permissions") p
                   where p->>'subject' = 'INTEGRATION'
               );`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`set local lock_timeout = '5s';`);
        this.addSql(
            `update "roles"
             set "permissions" = coalesce((
                 select jsonb_agg(p) from jsonb_array_elements("permissions") p
                 where p->>'subject' <> 'INTEGRATION'
             ), '[]'::jsonb)
             where "permissions" @> '[{"subject":"INTEGRATION"}]'::jsonb;`
        );
        // Activity rows are append-only; NOT VALID keeps any existing row.
        this.addSql(
            `alter table "activities" drop constraint if exists "activities_subject_check";`
        );
        this.addSql(
            `alter table "activities" add constraint "activities_subject_check" check("subject" in (${SUBJECTS_BEFORE})) not valid;`
        );
    }
}
