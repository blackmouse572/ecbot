import { Migration } from '@mikro-orm/migrations';

// Orders the agent saves with its save_order tool get their own source, BOT,
// so the Đơn hàng page tells them apart from the classifier's "Có thể đã mua"
// drafts (CHAT). MikroORM compares the column's enum with this check
// constraint, so `migration:check` fails until it lists BOT too.
const BEFORE = `'CHAT', 'MANUAL', 'IMPORT'`;
const AFTER = `${BEFORE}, 'BOT'`;

export class Migration20261221130000_order_source_bot extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "orders" drop constraint if exists "orders_source_check";`
        );
        this.addSql(
            `alter table "orders" add constraint "orders_source_check" check("source" in (${AFTER}));`
        );
    }

    override async down(): Promise<void> {
        this.addSql(
            `update "orders" set "source" = 'CHAT' where "source" = 'BOT';`
        );
        this.addSql(
            `alter table "orders" drop constraint if exists "orders_source_check";`
        );
        this.addSql(
            `alter table "orders" add constraint "orders_source_check" check("source" in (${BEFORE}));`
        );
    }
}
