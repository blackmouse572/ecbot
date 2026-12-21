import { Migration } from '@mikro-orm/migrations';

// Integrations (a workspace's Telegram bot or webhook) and the chat links that
// bind a member's private chat to one. The permission grant is the next
// migration.

export class Migration20261221082542_integration_tables extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create table "integrations" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "workspace_id" uuid null, "provider" text check ("provider" in ('TELEGRAM', 'WEBHOOK', 'ZALO_BOT')) not null, "name" varchar(255) not null, "external_id" varchar(255) null, "credential" text not null, "config" jsonb not null default '{}', "status" text check ("status" in ('ACTIVE', 'ERROR', 'DISABLED')) not null default 'ACTIVE', "failing_since" timestamptz null, "last_error" text null, "last_success_at" timestamptz null, "disabled_at" timestamptz null, constraint "integrations_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "integrations_deleted_at_index" on "integrations" ("deleted_at");`
        );
        this.addSql(
            `create index "integrations_created_at_index" on "integrations" ("created_at");`
        );
        // Every event looks its integrations up by workspace.
        this.addSql(
            `create index "integrations_workspace_id_index" on "integrations" ("workspace_id");`
        );

        this.addSql(
            `create table "integration_chat_links" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "integration_id" uuid not null, "user_id" uuid not null, "external_chat_id" varchar(255) not null, "display_name" varchar(255) null, "status" text check ("status" in ('ACTIVE', 'INACTIVE')) not null default 'ACTIVE', "muted_events" text[] not null default '{}', constraint "integration_chat_links_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "integration_chat_links_deleted_at_index" on "integration_chat_links" ("deleted_at");`
        );
        this.addSql(
            `create index "integration_chat_links_created_at_index" on "integration_chat_links" ("created_at");`
        );
        this.addSql(
            `create index "integration_chat_links_integration_id_index" on "integration_chat_links" ("integration_id");`
        );

        this.addSql(
            `alter table "integrations" add constraint "integrations_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "integrations" add constraint "integrations_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "integrations" add constraint "integrations_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "integrations" add constraint "integrations_workspace_id_foreign" foreign key ("workspace_id") references "workspaces" ("id") on update cascade on delete cascade;`
        );

        this.addSql(
            `alter table "integration_chat_links" add constraint "integration_chat_links_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "integration_chat_links" add constraint "integration_chat_links_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "integration_chat_links" add constraint "integration_chat_links_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "integration_chat_links" add constraint "integration_chat_links_integration_id_foreign" foreign key ("integration_id") references "integrations" ("id") on update cascade on delete cascade;`
        );
        this.addSql(
            `alter table "integration_chat_links" add constraint "integration_chat_links_user_id_foreign" foreign key ("user_id") references "users" ("id") on update cascade on delete cascade;`
        );

        // Partial unique indexes: MikroORM cannot express them, and they only
        // bind live rows so a soft-deleted row never blocks a reconnect.
        this.addSql(
            `create unique index "integrations_provider_external_id_live" on "integrations" ("provider", "external_id") where "deleted" = false and "external_id" is not null;`
        );
        this.addSql(
            `create unique index "integrations_one_bot_per_workspace" on "integrations" ("workspace_id", "provider") where "deleted" = false and "provider" <> 'WEBHOOK';`
        );
        this.addSql(
            `create unique index "integrations_one_platform_bot" on "integrations" ("provider") where "deleted" = false and "workspace_id" is null;`
        );
        this.addSql(
            `create unique index "integration_chat_links_user_live" on "integration_chat_links" ("integration_id", "user_id") where "deleted" = false;`
        );
        this.addSql(
            `create unique index "integration_chat_links_chat_live" on "integration_chat_links" ("integration_id", "external_chat_id") where "deleted" = false;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`drop table if exists "integration_chat_links" cascade;`);
        this.addSql(`drop table if exists "integrations" cascade;`);
    }
}
