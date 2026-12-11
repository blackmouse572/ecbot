import { Migration } from '@mikro-orm/migrations';

// Sign-up screen 2: team size and where the owner heard about Ecbot.
export class Migration20261211100000_workspace_signup_answers extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "workspaces" add column "team_size" text check ("team_size" in ('SOLO', 'TWO_TO_FIVE', 'SIX_TO_TWENTY', 'OVER_TWENTY')) null, add column "acquisition_source" text check ("acquisition_source" in ('FACEBOOK', 'TIKTOK', 'GOOGLE', 'FRIEND', 'COMMUNITY', 'OTHER')) null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(
            `alter table "workspaces" drop column "team_size", drop column "acquisition_source";`
        );
    }
}
