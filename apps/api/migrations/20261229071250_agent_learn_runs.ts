import { Migration } from '@mikro-orm/migrations';

// Agent builder learn runs: the background job that reads picked channels and
// keeps only the learned draft (no chats), deleted after 7 days.

export class Migration20261229071250_agent_learn_runs extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create table "agent_learn_runs" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "workspace_id" uuid not null, "status" text check ("status" in ('QUEUED', 'RUNNING', 'DONE', 'FAILED', 'CANCELLED')) not null, "step" text check ("step" in ('read', 'choose', 'extract', 'check', 'escalate', 'write')) null, "account_ids" jsonb not null, "chats_per_channel" int not null, "sources" jsonb null, "draft" jsonb null, "error" text check ("error" in ('NOTHING_READ', 'NO_TOKENS', 'AI_FAILED')) null, "started_at" timestamptz null, "finished_at" timestamptz null, constraint "agent_learn_runs_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "agent_learn_runs_deleted_at_index" on "agent_learn_runs" ("deleted_at");`
        );
        this.addSql(
            `create index "agent_learn_runs_created_at_index" on "agent_learn_runs" ("created_at");`
        );
        this.addSql(
            `create index "agent_learn_runs_workspace_id_status_index" on "agent_learn_runs" ("workspace_id", "status");`
        );

        this.addSql(
            `alter table "agent_learn_runs" add constraint "agent_learn_runs_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "agent_learn_runs" add constraint "agent_learn_runs_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "agent_learn_runs" add constraint "agent_learn_runs_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "agent_learn_runs" add constraint "agent_learn_runs_workspace_id_foreign" foreign key ("workspace_id") references "workspaces" ("id") on update cascade on delete cascade;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`drop table if exists "agent_learn_runs" cascade;`);
    }
}
