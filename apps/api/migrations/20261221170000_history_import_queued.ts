import { Migration } from '@mikro-orm/migrations';

// One old-message import runs at a time per workspace; the others wait as
// QUEUED (a new account_history_imports.status value).
export class Migration20261221170000_history_import_queued extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "account_history_imports" drop constraint if exists "account_history_imports_status_check";`
        );
        this.addSql(
            `alter table "account_history_imports" add constraint "account_history_imports_status_check" check("status" in ('WAITING_AGENT', 'QUEUED', 'RUNNING', 'PAUSED', 'FULL', 'DONE', 'FAILED'));`
        );
    }

    override async down(): Promise<void> {
        // A queued import has not stored anything yet: it goes back to waiting.
        this.addSql(
            `update "account_history_imports" set "status" = 'WAITING_AGENT' where "status" = 'QUEUED';`
        );
        this.addSql(
            `alter table "account_history_imports" drop constraint if exists "account_history_imports_status_check";`
        );
        this.addSql(
            `alter table "account_history_imports" add constraint "account_history_imports_status_check" check("status" in ('WAITING_AGENT', 'RUNNING', 'PAUSED', 'FULL', 'DONE', 'FAILED'));`
        );
    }
}
