import { Migration } from '@mikro-orm/migrations';

// "Dùng lần cuối" on the API key list: the last call made with each key.
export class Migration20261224052448_client_credential_last_used extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "client_credentials" add column "last_used_at" timestamptz null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(
            `alter table "client_credentials" drop column "last_used_at";`
        );
    }
}
