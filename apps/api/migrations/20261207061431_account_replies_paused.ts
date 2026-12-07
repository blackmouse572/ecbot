import { Migration } from '@mikro-orm/migrations';

export class Migration20261207061431 extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "accounts" add column "replies_paused" boolean not null default false;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`alter table "accounts" drop column "replies_paused";`);
    }
}
