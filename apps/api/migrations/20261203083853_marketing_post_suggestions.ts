import { Migration } from '@mikro-orm/migrations';

// Bài đăng Gợi ý: the bot's weekly suggestions (status SUGGESTED, with why)
// and Cài đặt gợi ý per workspace.
export class Migration20261203083853_marketing_post_suggestions extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "marketing_posts" drop constraint if exists "marketing_posts_status_check";`
        );

        this.addSql(
            `alter table "marketing_settings" add column "post_suggest" jsonb null;`
        );

        this.addSql(
            `alter table "marketing_posts" add column "reason" varchar(200) null;`
        );
        this.addSql(
            `alter table "marketing_posts" add constraint "marketing_posts_status_check" check("status" in ('SUGGESTED', 'DRAFT', 'SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'FAILED'));`
        );
    }

    override async down(): Promise<void> {
        // A suggestion cannot satisfy the old constraint; nothing was posted from it.
        this.addSql(
            `delete from "marketing_posts" where "status" = 'SUGGESTED';`
        );
        this.addSql(
            `alter table "marketing_posts" drop constraint if exists "marketing_posts_status_check";`
        );

        this.addSql(`alter table "marketing_posts" drop column "reason";`);

        this.addSql(
            `alter table "marketing_posts" add constraint "marketing_posts_status_check" check("status" in ('DRAFT', 'SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'FAILED'));`
        );

        this.addSql(
            `alter table "marketing_settings" drop column "post_suggest";`
        );
    }
}
