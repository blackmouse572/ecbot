import { Migration } from '@mikro-orm/migrations';

// Tạo tuỳ chỉnh (#506): a send's steps, Tin 2 and on, and where each
// customer is in them. One offer a day now holds for Tin 1 only: a send's
// later messages follow steps the customer is already in.

export class Migration20261128163549_marketing_journeys extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create table "marketing_journeys" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "workspace_id" uuid not null, "send_id" uuid not null, "customer_id" uuid not null, "status" text check ("status" in ('RUNNING', 'DONE', 'STOPPED')) not null default 'RUNNING', "stop_reason" text check ("stop_reason" in ('OPTED_OUT', 'ORDERED', 'REPLIED', 'TURNED_OFF', 'NOT_SENT')) null, "path" jsonb not null, "due_at" timestamptz null, "started_at" timestamptz not null, "replied_at" timestamptz null, constraint "marketing_journeys_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "marketing_journeys_deleted_at_index" on "marketing_journeys" ("deleted_at");`
        );
        this.addSql(
            `create index "marketing_journeys_created_at_index" on "marketing_journeys" ("created_at");`
        );
        this.addSql(
            `create index "marketing_journeys_status_due_at_index" on "marketing_journeys" ("status", "due_at");`
        );
        this.addSql(
            `alter table "marketing_journeys" add constraint "marketing_journeys_send_id_customer_id_unique" unique ("send_id", "customer_id");`
        );

        this.addSql(
            `alter table "marketing_journeys" add constraint "marketing_journeys_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "marketing_journeys" add constraint "marketing_journeys_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "marketing_journeys" add constraint "marketing_journeys_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "marketing_journeys" add constraint "marketing_journeys_workspace_id_foreign" foreign key ("workspace_id") references "workspaces" ("id") on update cascade;`
        );
        this.addSql(
            `alter table "marketing_journeys" add constraint "marketing_journeys_send_id_foreign" foreign key ("send_id") references "marketing_sends" ("id") on update cascade on delete cascade;`
        );
        this.addSql(
            `alter table "marketing_journeys" add constraint "marketing_journeys_customer_id_foreign" foreign key ("customer_id") references "customers" ("id") on update cascade on delete cascade;`
        );

        this.addSql(
            `alter table "marketing_sends" add column "follow_ups" jsonb not null default '[]', add column "steps" jsonb null, add column "stop_on_order" boolean not null default true, add column "stop_on_reply" boolean not null default true;`
        );

        this.addSql(
            `alter table "marketing_messages" add column "journey_id" uuid null, add column "message_index" smallint not null default 0;`
        );
        this.addSql(
            `alter table "marketing_messages" add constraint "marketing_messages_journey_id_foreign" foreign key ("journey_id") references "marketing_journeys" ("id") on update cascade on delete cascade;`
        );
        this.addSql(
            `create index "marketing_messages_journey_id_index" on "marketing_messages" ("journey_id");`
        );

        this.addSql(
            `drop index "marketing_messages_customer_id_send_day_unique";`
        );
        this.addSql(
            `create unique index "marketing_messages_customer_id_send_day_unique" on "marketing_messages" ("customer_id", "send_day") where "status" in ('QUEUED', 'SENT') and "message_index" = 0;`
        );
    }

    override async down(): Promise<void> {
        // Later messages leave first, so a customer is back to one row a day.
        this.addSql(
            `delete from "marketing_messages" where "message_index" > 0;`
        );
        this.addSql(
            `drop index "marketing_messages_customer_id_send_day_unique";`
        );
        this.addSql(
            `create unique index "marketing_messages_customer_id_send_day_unique" on "marketing_messages" ("customer_id", "send_day") where "status" in ('QUEUED', 'SENT');`
        );

        this.addSql(`drop index "marketing_messages_journey_id_index";`);
        this.addSql(
            `alter table "marketing_messages" drop constraint "marketing_messages_journey_id_foreign";`
        );

        this.addSql(
            `alter table "marketing_messages" drop column "journey_id", drop column "message_index";`
        );

        this.addSql(
            `alter table "marketing_sends" drop column "follow_ups", drop column "steps", drop column "stop_on_order", drop column "stop_on_reply";`
        );

        this.addSql(`drop table if exists "marketing_journeys" cascade;`);
    }
}
