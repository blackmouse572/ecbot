import { Migration } from '@mikro-orm/migrations';

// #658 Q6/Q7 (MKT-C26/C23): `marketing_messages.skip_reason` gains PAUSED,
// HOSTILE and SEND_OFF — the delivery re-check and "Tắt tự gửi". MikroORM
// compares the column's enum with this check constraint, so `migration:check`
// fails until the constraint lists them too.
const BEFORE = `'NO_CHANNEL', 'WINDOW_CLOSED', 'OPTED_OUT', 'ACCOUNT_BLOCKED', 'SEND_HOURS_ENDED', 'OFFERED_TODAY'`;
const AFTER = `'NO_CHANNEL', 'WINDOW_CLOSED', 'OPTED_OUT', 'PAUSED', 'HOSTILE', 'SEND_OFF', 'ACCOUNT_BLOCKED', 'SEND_HOURS_ENDED', 'OFFERED_TODAY'`;

export class Migration20261129100100_marketing_skip_reasons extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "marketing_messages" drop constraint if exists "marketing_messages_skip_reason_check";`
        );
        this.addSql(
            `alter table "marketing_messages" add constraint "marketing_messages_skip_reason_check" check("skip_reason" in (${AFTER}));`
        );
    }

    override async down(): Promise<void> {
        // A row carrying one of the new reasons cannot satisfy the old
        // constraint; it reads as "ended without a reason" again.
        this.addSql(
            `update "marketing_messages"
                set "skip_reason" = null
              where "skip_reason" in ('PAUSED', 'HOSTILE', 'SEND_OFF');`
        );
        this.addSql(
            `alter table "marketing_messages" drop constraint if exists "marketing_messages_skip_reason_check";`
        );
        this.addSql(
            `alter table "marketing_messages" add constraint "marketing_messages_skip_reason_check" check("skip_reason" in (${BEFORE}));`
        );
    }
}
