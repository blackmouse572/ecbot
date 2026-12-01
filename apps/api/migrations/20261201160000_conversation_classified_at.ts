import { Migration } from '@mikro-orm/migrations';

// The customer message the classifier last read in a conversation, so a sweep
// can queue the conversations it has not read since their latest message.
export class Migration20261201160000_conversation_classified_at extends Migration {
    override async up(): Promise<void> {
        this.addSql(`set local lock_timeout = '5s';`);
        this.addSql(
            `alter table "conversations" add column if not exists "classified_at" timestamptz null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`set local lock_timeout = '5s';`);
        this.addSql(
            `alter table "conversations" drop column if exists "classified_at";`
        );
    }
}
