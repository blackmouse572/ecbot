import { Migration } from '@mikro-orm/migrations';

// "Khách đến từ": one row each time a customer reaches a chat, and from where
// (an ad, a website page, a post, a story, a link code, or Nhắn thẳng).
export class Migration20261224083806_customer_arrivals extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create table "customer_arrivals" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "workspace_id" uuid not null, "conversation_id" uuid not null, "account_id" uuid not null, "kind" text check ("kind" in ('AD', 'WEBSITE', 'POST', 'STORY', 'LINK', 'DIRECT')) not null, "key" varchar(255) not null, "label" varchar(200) null, "detail" jsonb not null default '{}', "message_id" uuid null, constraint "customer_arrivals_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "customer_arrivals_deleted_at_index" on "customer_arrivals" ("deleted_at");`
        );
        this.addSql(
            `create index "customer_arrivals_created_at_index" on "customer_arrivals" ("created_at");`
        );
        this.addSql(
            `create index "customer_arrivals_workspace_id_kind_key_index" on "customer_arrivals" ("workspace_id", "kind", "key");`
        );
        this.addSql(
            `create index "customer_arrivals_workspace_id_created_at_index" on "customer_arrivals" ("workspace_id", "created_at");`
        );
        this.addSql(
            `create index "customer_arrivals_conversation_id_created_at_index" on "customer_arrivals" ("conversation_id", "created_at");`
        );

        this.addSql(
            `alter table "customer_arrivals" add constraint "customer_arrivals_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "customer_arrivals" add constraint "customer_arrivals_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "customer_arrivals" add constraint "customer_arrivals_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "customer_arrivals" add constraint "customer_arrivals_workspace_id_foreign" foreign key ("workspace_id") references "workspaces" ("id") on update cascade;`
        );
        this.addSql(
            `alter table "customer_arrivals" add constraint "customer_arrivals_conversation_id_foreign" foreign key ("conversation_id") references "conversations" ("id") on update cascade on delete cascade;`
        );
        this.addSql(
            `alter table "customer_arrivals" add constraint "customer_arrivals_account_id_foreign" foreign key ("account_id") references "accounts" ("id") on update cascade on delete cascade;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`drop table if exists "customer_arrivals" cascade;`);
    }
}
