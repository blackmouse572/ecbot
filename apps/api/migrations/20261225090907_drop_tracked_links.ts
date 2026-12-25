import { Migration } from '@mikro-orm/migrations';

export class Migration20261225090907_drop_tracked_links extends Migration {
    override async up(): Promise<void> {
        // Nguồn khách is gone (Khách đến từ replaced it): its SOURCE events,
        // first-source columns and the tracked links themselves.
        this.addSql(
            `alter table "customer_marketing_states" drop constraint "customer_marketing_states_first_tracked_link_id_foreign";`
        );

        this.addSql(
            `alter table "marketing_events" drop constraint if exists "marketing_events_kind_check";`
        );
        this.addSql(`delete from "marketing_events" where "kind" = 'SOURCE';`);

        this.addSql(`drop index "marketing_events_tracked_link_id_index";`);
        this.addSql(
            `alter table "marketing_events" drop column "tracked_link_id";`
        );

        this.addSql(
            `alter table "marketing_events" add constraint "marketing_events_kind_check" check("kind" in ('STAGE', 'PERMISSION', 'CONSENT_ASKED', 'HOSTILE', 'REACTION', 'INTENT', 'FOLLOW'));`
        );

        this.addSql(
            `drop index "customer_marketing_states_first_source_index";`
        );
        this.addSql(
            `alter table "customer_marketing_states" drop column "first_tracked_link_id", drop column "first_source_at";`
        );

        this.addSql(`drop table if exists "tracked_links" cascade;`);
    }

    // Brings back the empty tables and columns; deleted links and SOURCE
    // events are not restored.
    override async down(): Promise<void> {
        this.addSql(
            `create table "tracked_links" ("id" uuid not null default gen_random_uuid(), "deleted" bool not null default false, "created_at" timestamptz(6) not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz(6) null, "updated_by_id" uuid null, "deleted_at" timestamptz(6) null, "deleted_by_id" uuid null, "workspace_id" uuid not null, "parent_id" uuid null, "account_id" uuid not null, "kind" text check ("kind" in ('LINK', 'QR', 'KOL', 'POST', 'AD')) not null default 'LINK', "status" text check ("status" in ('ACTIVE', 'STOPPED')) not null default 'ACTIVE', "name" varchar(120) not null, "code" varchar(64) not null, "greeting" text null, "tag_ids" jsonb not null default '[]', "promises_offer" bool not null default false, "target_url" text null, constraint "tracked_links_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "tracked_links_created_at_index" on "tracked_links" ("created_at");`
        );
        this.addSql(
            `create index "tracked_links_deleted_at_index" on "tracked_links" ("deleted_at");`
        );
        this.addSql(
            `alter table "tracked_links" add constraint "tracked_links_workspace_id_code_unique" unique ("workspace_id", "code");`
        );
        this.addSql(
            `create index "tracked_links_workspace_id_parent_id_index" on "tracked_links" ("workspace_id", "parent_id");`
        );

        this.addSql(
            `alter table "tracked_links" add constraint "tracked_links_account_id_foreign" foreign key ("account_id") references "accounts" ("id") on update cascade on delete no action;`
        );
        this.addSql(
            `alter table "tracked_links" add constraint "tracked_links_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "tracked_links" add constraint "tracked_links_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "tracked_links" add constraint "tracked_links_parent_id_foreign" foreign key ("parent_id") references "tracked_links" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "tracked_links" add constraint "tracked_links_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "tracked_links" add constraint "tracked_links_workspace_id_foreign" foreign key ("workspace_id") references "workspaces" ("id") on update cascade on delete no action;`
        );

        this.addSql(
            `alter table "marketing_events" drop constraint if exists "marketing_events_kind_check";`
        );

        this.addSql(
            `alter table "customer_marketing_states" add column "first_tracked_link_id" uuid null, add column "first_source_at" timestamptz(6) null;`
        );
        this.addSql(
            `alter table "customer_marketing_states" add constraint "customer_marketing_states_first_tracked_link_id_foreign" foreign key ("first_tracked_link_id") references "tracked_links" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `create index "customer_marketing_states_first_source_index" on "customer_marketing_states" ("workspace_id", "first_tracked_link_id");`
        );

        this.addSql(
            `alter table "marketing_events" add column "tracked_link_id" uuid null;`
        );
        this.addSql(
            `alter table "marketing_events" add constraint "marketing_events_kind_check" check("kind" in ('STAGE', 'PERMISSION', 'CONSENT_ASKED', 'HOSTILE', 'REACTION', 'INTENT', 'SOURCE', 'FOLLOW'));`
        );
        this.addSql(
            `create index "marketing_events_tracked_link_id_index" on "marketing_events" ("tracked_link_id");`
        );
    }
}
