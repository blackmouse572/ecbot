import { Migration } from '@mikro-orm/migrations';

// Sign-up answers: team size, where the owner heard about Ecbot, and the
// business type the first agent starts on.
export class Migration20261228080000_workspace_signup_answers extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "workspaces" add column "team_size" text check ("team_size" in ('SOLO', 'TWO_TO_FIVE', 'SIX_TO_TWENTY', 'OVER_TWENTY')) null, add column "acquisition_source" text check ("acquisition_source" in ('FACEBOOK', 'TIKTOK', 'GOOGLE', 'FRIEND', 'COMMUNITY', 'OTHER')) null, add column "business_type" varchar(50) null;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(
            `alter table "workspaces" drop column "team_size", drop column "acquisition_source", drop column "business_type";`
        );
    }
}
