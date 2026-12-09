import { Migration } from '@mikro-orm/migrations';

export class Migration20261209020000 extends Migration {
    // Agents made before this stay off; new agents default to on.
    override async up(): Promise<void> {
        this.addSql(
            `alter table "chatbots" add column "abandoned_intent_followup" boolean not null default false;`
        );
        this.addSql(
            `alter table "chatbots" alter column "abandoned_intent_followup" set default true;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(
            `alter table "chatbots" drop column "abandoned_intent_followup";`
        );
    }
}
