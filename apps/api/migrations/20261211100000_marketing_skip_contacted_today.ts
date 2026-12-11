import { Migration } from '@mikro-orm/migrations';

// Phase 2 contact budget: `marketing_messages.skip_reason` gains
// CONTACTED_TODAY (an offer held because we started another message to the
// customer in the last 20 hours). MikroORM compares the column's enum with
// this check constraint, so `migration:check` fails until it lists it too.
const BEFORE = `'NO_CHANNEL', 'WINDOW_CLOSED', 'OPTED_OUT', 'PAUSED', 'HOSTILE', 'SEND_OFF', 'ACCOUNT_BLOCKED', 'SEND_HOURS_ENDED', 'OFFERED_TODAY'`;
const AFTER = `${BEFORE}, 'CONTACTED_TODAY'`;

export class Migration20261211100000_marketing_skip_contacted_today extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "marketing_messages" drop constraint if exists "marketing_messages_skip_reason_check";`
        );
        this.addSql(
            `alter table "marketing_messages" add constraint "marketing_messages_skip_reason_check" check("skip_reason" in (${AFTER}));`
        );
    }

    override async down(): Promise<void> {
        // A held offer cannot satisfy the old constraint; it reads as
        // "ended without a reason" again.
        this.addSql(
            `update "marketing_messages"
                set "skip_reason" = null
              where "skip_reason" = 'CONTACTED_TODAY';`
        );
        this.addSql(
            `alter table "marketing_messages" drop constraint if exists "marketing_messages_skip_reason_check";`
        );
        this.addSql(
            `alter table "marketing_messages" add constraint "marketing_messages_skip_reason_check" check("skip_reason" in (${BEFORE}));`
        );
    }
}
