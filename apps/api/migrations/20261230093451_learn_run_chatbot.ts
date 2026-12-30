import { Migration } from '@mikro-orm/migrations';

export class Migration20261230093451_learn_run_chatbot extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "agent_learn_runs" add column "chatbot_id" uuid null;`
        );
        this.addSql(
            `alter table "agent_learn_runs" add constraint "agent_learn_runs_chatbot_id_foreign" foreign key ("chatbot_id") references "chatbots" ("id") on update cascade on delete set null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(
            `alter table "agent_learn_runs" drop constraint "agent_learn_runs_chatbot_id_foreign";`
        );

        this.addSql(`alter table "agent_learn_runs" drop column "chatbot_id";`);
    }
}
