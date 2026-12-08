import { Migration } from '@mikro-orm/migrations';

export class Migration20261208180000 extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "conversations" add column "customer_delivered_at" timestamptz null, add column "customer_read_at" timestamptz null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(
            `alter table "conversations" drop column "customer_delivered_at", drop column "customer_read_at";`
        );
    }
}
