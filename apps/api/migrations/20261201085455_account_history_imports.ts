import { Migration } from '@mikro-orm/migrations';

// Import of a channel's old messages, chosen when it is connected: one row per
// channel holds the job's status, cursor and counts.
export class Migration20261201085455_account_history_imports extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create table "account_history_imports" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "account_id" uuid not null, "status" text check ("status" in ('WAITING_AGENT', 'RUNNING', 'PAUSED', 'FULL', 'DONE', 'FAILED')) not null, "days" int not null, "since" timestamptz not null, "conversation_ids" jsonb null, "total" int null, "done" int not null default 0, "messages" int not null default 0, "new_customers" int not null default 0, "failures" int not null default 0, "started_at" timestamptz null, "finished_at" timestamptz null, "last_error" varchar(500) null, constraint "account_history_imports_pkey" primary key ("id"));`
        );
        this.addSql(
            `alter table "account_history_imports" add constraint "account_history_imports_account_id_unique" unique ("account_id");`
        );
        this.addSql(
            `create index "account_history_imports_deleted_at_index" on "account_history_imports" ("deleted_at");`
        );
        this.addSql(
            `create index "account_history_imports_created_at_index" on "account_history_imports" ("created_at");`
        );

        this.addSql(
            `alter table "account_history_imports" add constraint "account_history_imports_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "account_history_imports" add constraint "account_history_imports_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "account_history_imports" add constraint "account_history_imports_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "account_history_imports" add constraint "account_history_imports_account_id_foreign" foreign key ("account_id") references "accounts" ("id") on update cascade on delete cascade;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`drop table if exists "account_history_imports" cascade;`);
    }
}
