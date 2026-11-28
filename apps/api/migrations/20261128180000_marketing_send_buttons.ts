import { Migration } from '@mikro-orm/migrations';

// Tạo tuỳ chỉnh (#506): link and "Gửi tin tiếp" buttons under Tin 1. Tin 2
// and on keep theirs in follow_ups.

export class Migration20261128180000_marketing_send_buttons extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "marketing_sends" add column "buttons" jsonb not null default '[]';`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`alter table "marketing_sends" drop column "buttons";`);
    }
}
