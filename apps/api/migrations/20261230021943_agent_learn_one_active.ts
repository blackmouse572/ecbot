import { Migration } from '@mikro-orm/migrations';

export class Migration20261230021943_agent_learn_one_active extends Migration {
    override async up(): Promise<void> {
        // Before this index, two quick starts could leave a workspace with two
        // active runs. Keep the newest one and cancel the rest, or the index
        // cannot be built.
        this.addSql(
            `update "agent_learn_runs" set "status" = 'CANCELLED', "finished_at" = now() where "deleted" = false and "status" in ('QUEUED', 'RUNNING') and "id" not in (select distinct on ("workspace_id") "id" from "agent_learn_runs" where "deleted" = false and "status" in ('QUEUED', 'RUNNING') order by "workspace_id", "created_at" desc);`
        );
        this.addSql(
            `create unique index "agent_learn_runs_one_active" on "agent_learn_runs" ("workspace_id") where "deleted" = false and "status" in ('QUEUED', 'RUNNING');`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`drop index "agent_learn_runs_one_active";`);
    }
}
