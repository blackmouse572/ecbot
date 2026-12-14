import { Migration } from '@mikro-orm/migrations';

// "Ghi nhớ": lasting facts the shop remembers about a customer (allergies,
// preferences, who they come with). Deleted rows stay soft-deleted so the
// classifier does not add back what staff removed.
export class Migration20261214080000_customer_facts extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create table "customer_facts" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "workspace_id" uuid not null, "customer_id" uuid not null, "kind" text check ("kind" in ('ALLERGY_DIET', 'PREFERENCE', 'COMPANION', 'CONTACT', 'OTHER')) not null, "text" varchar(200) not null, "source" text check ("source" in ('CLASSIFIER', 'STAFF')) not null, "source_message_id" uuid null, constraint "customer_facts_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "customer_facts_deleted_at_index" on "customer_facts" ("deleted_at");`
        );
        this.addSql(
            `create index "customer_facts_created_at_index" on "customer_facts" ("created_at");`
        );
        this.addSql(
            `create index "customer_facts_customer_id_deleted_index" on "customer_facts" ("customer_id", "deleted");`
        );
        this.addSql(
            `alter table "customer_facts" add constraint "customer_facts_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "customer_facts" add constraint "customer_facts_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "customer_facts" add constraint "customer_facts_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "customer_facts" add constraint "customer_facts_workspace_id_foreign" foreign key ("workspace_id") references "workspaces" ("id") on update cascade;`
        );
        this.addSql(
            `alter table "customer_facts" add constraint "customer_facts_customer_id_foreign" foreign key ("customer_id") references "customers" ("id") on update cascade on delete cascade;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(`drop table if exists "customer_facts" cascade;`);
    }
}
