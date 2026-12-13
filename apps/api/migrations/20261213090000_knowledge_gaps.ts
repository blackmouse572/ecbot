import { Migration } from '@mikro-orm/migrations';

// Questions the agent could not answer, found by the customer classifier
// and shown on the dashboard under "Thiếu kiến thức".
export class Migration20261213090000_knowledge_gaps extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create table "knowledge_gaps" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "workspace_id" uuid not null, "chatbot_id" uuid not null, "question" varchar(255) not null, "question_key" varchar(255) not null, "ask_count" int not null default 1, "last_asked_at" timestamptz not null, "asked_conversation_ids" text[] not null default '{}', "status" text check ("status" in ('OPEN', 'ADDED', 'DISMISSED')) not null default 'OPEN', constraint "knowledge_gaps_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "knowledge_gaps_deleted_at_index" on "knowledge_gaps" ("deleted_at");`
        );
        this.addSql(
            `create index "knowledge_gaps_created_at_index" on "knowledge_gaps" ("created_at");`
        );
        this.addSql(
            `create index "knowledge_gaps_workspace_id_status_index" on "knowledge_gaps" ("workspace_id", "status");`
        );
        this.addSql(
            `create unique index "knowledge_gaps_chatbot_id_question_key_live_unique" on "knowledge_gaps" ("chatbot_id", "question_key") where "deleted_at" is null;`
        );

        this.addSql(
            `alter table "knowledge_gaps" add constraint "knowledge_gaps_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "knowledge_gaps" add constraint "knowledge_gaps_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "knowledge_gaps" add constraint "knowledge_gaps_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "knowledge_gaps" add constraint "knowledge_gaps_workspace_id_foreign" foreign key ("workspace_id") references "workspaces" ("id") on update cascade;`
        );
        this.addSql(
            `alter table "knowledge_gaps" add constraint "knowledge_gaps_chatbot_id_foreign" foreign key ("chatbot_id") references "chatbots" ("id") on update cascade;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`drop table if exists "knowledge_gaps" cascade;`);
    }
}
