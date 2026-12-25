import { Migration } from '@mikro-orm/migrations';

export class Migration20261225072605 extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "marketing_profiles" add column "draft" jsonb null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`alter table "marketing_profiles" drop column "draft";`);
    }
}
