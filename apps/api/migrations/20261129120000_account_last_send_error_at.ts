import { Migration } from '@mikro-orm/migrations';

// Channel health: when the recorded send error (`lastSendError`) happened, so
// the failing-channel banner can say how old the error it shows is.
export class Migration20261129120000_account_last_send_error_at extends Migration {
    override async up(): Promise<void> {
        this.addSql(`set local lock_timeout = '5s';`);
        this.addSql(
            `alter table "accounts" add column if not exists "last_send_error_at" timestamptz null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`set local lock_timeout = '5s';`);
        this.addSql(
            `alter table "accounts" drop column if exists "last_send_error_at";`
        );
    }
}
