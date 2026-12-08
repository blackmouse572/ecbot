import { Migration } from '@mikro-orm/migrations';

export class Migration20261208093852 extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "messages" add column "tool_notes" jsonb null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`alter table "messages" drop column "tool_notes";`);
    }
}
