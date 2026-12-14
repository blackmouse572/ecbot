import { Migration } from '@mikro-orm/migrations';

// Values a super admin saves from the admin app for an allowlisted system
// setting (AI models, timeouts). No row = the reading service's env/default.
// Never holds secrets.
export class Migration20261214145713_system_settings extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create table "system_settings" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "key" varchar(80) not null, "value" jsonb not null, constraint "system_settings_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "system_settings_deleted_at_index" on "system_settings" ("deleted_at");`
        );
        this.addSql(
            `create index "system_settings_created_at_index" on "system_settings" ("created_at");`
        );
        this.addSql(
            `alter table "system_settings" add constraint "system_settings_key_unique" unique ("key");`
        );

        this.addSql(
            `alter table "system_settings" add constraint "system_settings_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "system_settings" add constraint "system_settings_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "system_settings" add constraint "system_settings_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`drop table if exists "system_settings" cascade;`);
    }
}
