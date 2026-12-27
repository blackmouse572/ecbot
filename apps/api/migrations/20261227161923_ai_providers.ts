import { Migration } from '@mikro-orm/migrations';

export class Migration20261227161923_ai_providers extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create table "ai_providers" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "slug" varchar(32) not null, "name" varchar(80) not null, "kind" text check ("kind" in ('OPENROUTER', 'ANTHROPIC', 'OPENAI', 'GOOGLE', 'WORKERS_AI', 'BEDROCK', 'OPENAI_COMPATIBLE')) not null, "api_key" text null, "key_last4" varchar(4) null, "base_url" varchar(300) null, "settings" jsonb null, constraint "ai_providers_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "ai_providers_deleted_at_index" on "ai_providers" ("deleted_at");`
        );
        this.addSql(
            `create index "ai_providers_created_at_index" on "ai_providers" ("created_at");`
        );
        this.addSql(
            `alter table "ai_providers" add constraint "ai_providers_slug_unique" unique ("slug");`
        );

        this.addSql(
            `alter table "ai_providers" add constraint "ai_providers_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "ai_providers" add constraint "ai_providers_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "ai_providers" add constraint "ai_providers_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`drop table if exists "ai_providers" cascade;`);
    }
}
