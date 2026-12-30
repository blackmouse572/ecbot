import { Migration } from '@mikro-orm/migrations';

export class Migration20261230021943_agent_learn_one_active extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create unique index "agent_learn_runs_one_active" on "agent_learn_runs" ("workspace_id") where "deleted" = false and "status" in ('QUEUED', 'RUNNING');`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`drop index "agent_learn_runs_one_active";`);
    }
}
