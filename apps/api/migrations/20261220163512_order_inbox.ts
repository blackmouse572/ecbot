import { Migration } from '@mikro-orm/migrations';

// Đơn hàng as an order inbox: per-order delivery phone/address, delivery
// state and "Cần kiểm tra", plus order_settings (on/off switch and the
// workspace's order code prefix + counter).

export class Migration20261220163512_order_inbox extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `create table "order_settings" ("id" uuid not null default gen_random_uuid(), "deleted" boolean not null default false, "created_at" timestamptz not null default CURRENT_TIMESTAMP, "created_by_id" uuid null, "updated_at" timestamptz null, "updated_by_id" uuid null, "deleted_at" timestamptz null, "deleted_by_id" uuid null, "workspace_id" uuid not null, "enabled" boolean not null default true, "code_prefix" varchar(8) not null default 'DH', "code_seq" int not null default 0, constraint "order_settings_pkey" primary key ("id"));`
        );
        this.addSql(
            `create index "order_settings_deleted_at_index" on "order_settings" ("deleted_at");`
        );
        this.addSql(
            `create index "order_settings_created_at_index" on "order_settings" ("created_at");`
        );
        this.addSql(
            `alter table "order_settings" add constraint "order_settings_workspace_id_unique" unique ("workspace_id");`
        );

        this.addSql(
            `alter table "order_settings" add constraint "order_settings_created_by_id_foreign" foreign key ("created_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "order_settings" add constraint "order_settings_updated_by_id_foreign" foreign key ("updated_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "order_settings" add constraint "order_settings_deleted_by_id_foreign" foreign key ("deleted_by_id") references "users" ("id") on update cascade on delete set null;`
        );
        this.addSql(
            `alter table "order_settings" add constraint "order_settings_workspace_id_foreign" foreign key ("workspace_id") references "workspaces" ("id") on update cascade;`
        );

        this.addSql(
            `alter table "orders" add column "phone" varchar(32) null, add column "address" text null, add column "delivery_status" text check ("delivery_status" in ('NOT_DELIVERED', 'DELIVERED')) not null default 'NOT_DELIVERED', add column "needs_review" boolean not null default false;`
        );
    }

    override async down(): Promise<void> {
        this.addSql(
            `alter table "orders" drop column "phone", drop column "address", drop column "delivery_status", drop column "needs_review";`
        );
        this.addSql(`drop table if exists "order_settings" cascade;`);
    }
}
