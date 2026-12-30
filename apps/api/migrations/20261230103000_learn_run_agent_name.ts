import { Migration } from '@mikro-orm/migrations';

export class Migration20261230103000_learn_run_agent_name extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "agent_learn_runs" add column "agent_name" varchar(120) null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`alter table "agent_learn_runs" drop column "agent_name";`);
    }
}
