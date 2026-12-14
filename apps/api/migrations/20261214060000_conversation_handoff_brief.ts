import { Migration } from '@mikro-orm/migrations';

// The brief staff read when a customer is handed to them (what the customer
// wants, what they gave, what the bot promised, what nobody answered).
export class Migration20261214060000_conversation_handoff_brief extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "conversations" add column "handoff_brief" jsonb null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`alter table "conversations" drop column "handoff_brief";`);
    }
}
