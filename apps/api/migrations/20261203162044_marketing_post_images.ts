import { Migration } from '@mikro-orm/migrations';

// Soạn bài photos: counted for the daily upload cap, swept when no post uses them.
export class Migration20261203162044_marketing_post_images extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create table "marketing_post_images" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "workspace_id" uuid not null, "key" varchar(255) not null, "url" varchar(500) not null, constraint "marketing_post_images_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "marketing_post_images_deleted_at_index" on "marketing_post_images" ("deleted_at");`
        );
        this.addSql(
            `create index "marketing_post_images_created_at_index" on "marketing_post_images" ("created_at");`
        );
        this.addSql(
            `create index "marketing_post_images_workspace_id_created_at_index" on "marketing_post_images" ("workspace_id", "created_at");`
        );
        this.addSql(
            `alter table "marketing_post_images" add constraint "marketing_post_images_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "marketing_post_images" add constraint "marketing_post_images_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "marketing_post_images" add constraint "marketing_post_images_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "marketing_post_images" add constraint "marketing_post_images_workspace_id_foreign" foreign key ("workspace_id") references "workspaces" ("id") on update cascade;`
        );
        // The sweep's "does any post hold this photo" check.
        this.addSql(
            `create index "marketing_posts_image_urls_index" on "marketing_posts" using gin ("image_urls" jsonb_path_ops);`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`drop index if exists "marketing_posts_image_urls_index";`);
        this.addSql(`drop table if exists "marketing_post_images" cascade;`);
    }
}
