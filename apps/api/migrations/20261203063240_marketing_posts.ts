import { Migration } from '@mikro-orm/migrations';

// Bài đăng: a shop's post, and one target row per Page or account it goes to.
export class Migration20261203063240_marketing_posts extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create table "marketing_posts" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "workspace_id" uuid not null, "text" text not null, "image_urls" jsonb not null default '[]', "variants" jsonb not null default '{}', "status" text check ("status" in ('DRAFT', 'SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'FAILED')) not null default 'DRAFT', "source" text check ("source" in ('MANUAL', 'SUGGESTION')) not null default 'MANUAL', "scheduled_at" timestamptz null, "published_at" timestamptz null, constraint "marketing_posts_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "marketing_posts_deleted_at_index" on "marketing_posts" ("deleted_at");`
        );
        this.addSql(
            `create index "marketing_posts_created_at_index" on "marketing_posts" ("created_at");`
        );
        this.addSql(
            `create index "marketing_posts_workspace_id_status_index" on "marketing_posts" ("workspace_id", "status");`
        );

        this.addSql(
            `create table "marketing_post_targets" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "post_id" uuid not null, "account_id" uuid not null, "status" text check ("status" in ('PENDING', 'PUBLISHED', 'FAILED')) not null default 'PENDING', "remote_id" varchar(255) null, "permalink" text null, "error" varchar(500) null, "published_at" timestamptz null, constraint "marketing_post_targets_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "marketing_post_targets_deleted_at_index" on "marketing_post_targets" ("deleted_at");`
        );
        this.addSql(
            `create index "marketing_post_targets_created_at_index" on "marketing_post_targets" ("created_at");`
        );
        this.addSql(
            `create index "marketing_post_targets_post_id_index" on "marketing_post_targets" ("post_id");`
        );
        this.addSql(
            `alter table "marketing_post_targets" add constraint "marketing_post_targets_post_id_account_id_unique" unique ("post_id", "account_id");`
        );

        this.addSql(
            `alter table "marketing_posts" add constraint "marketing_posts_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "marketing_posts" add constraint "marketing_posts_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "marketing_posts" add constraint "marketing_posts_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "marketing_posts" add constraint "marketing_posts_workspace_id_foreign" foreign key ("workspace_id") references "workspaces" ("id") on update cascade;`
        );

        this.addSql(
            `alter table "marketing_post_targets" add constraint "marketing_post_targets_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "marketing_post_targets" add constraint "marketing_post_targets_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "marketing_post_targets" add constraint "marketing_post_targets_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "marketing_post_targets" add constraint "marketing_post_targets_post_id_foreign" foreign key ("post_id") references "marketing_posts" ("id") on update cascade on delete cascade;`
        );
        this.addSql(
            `alter table "marketing_post_targets" add constraint "marketing_post_targets_account_id_foreign" foreign key ("account_id") references "accounts" ("id") on update cascade on delete cascade;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`drop table if exists "marketing_post_targets" cascade;`);
        this.addSql(`drop table if exists "marketing_posts" cascade;`);
    }
}
