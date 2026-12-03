import { Migration } from '@mikro-orm/migrations';

// Bài đăng: why an account did not get a post (Bật đăng bài, Kênh, Thử lại).
export class Migration20261203080000_marketing_post_target_error_code extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "marketing_post_targets" add column "error_code" text check ("error_code" in ('NEEDS_PERMISSION', 'NOT_CONNECTED', 'CHANNEL_NOT_SET', 'FAILED')) null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(
            `alter table "marketing_post_targets" drop column "error_code";`
        );
    }
}
