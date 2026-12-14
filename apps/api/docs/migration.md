# Overview

This documentation explains the MikroORM-based schema migration system used by the API:

- **Migration System**: MikroORM CLI migrations for the PostgreSQL schema
- **CLI Commands**: `pnpm` scripts (root and `apps/api`) wrapping the MikroORM CLI

Database seeding — the custom `nestjs-command` seed classes that populate initial data — is a separate system, documented in [Seeding](./seeding.md).

# Table of Contents

- [Overview](#overview)
- [Table of Contents](#table-of-contents)
- [Migration Commands](#migration-commands)
    - [From Project Root (Turborepo)](#from-project-root-turborepo)
    - [From API Directory](#from-api-directory)
- [Configuration](#configuration)
- [The Schema Snapshot](#the-schema-snapshot)
- [Creating Migrations](#creating-migrations)
    - [Automatic Migration Generation](#automatic-migration-generation)
    - [Manual Migration Creation](#manual-migration-creation)
    - [Migration File Structure](#migration-file-structure)
- [Running Migrations](#running-migrations)
    - [Execute Migrations](#execute-migrations)
    - [Check Migration Status](#check-migration-status)
    - [Fresh Database Setup](#fresh-database-setup)
    - [Locks on Busy Tables](#locks-on-busy-tables)
- [Database Seeding (MikroORM CLI)](#database-seeding-mikroorm-cli)
- [Environment Configuration](#environment-configuration)
    - [Environment-Specific Behavior](#environment-specific-behavior)
- [Examples](#examples)
    - [Migration Example](#migration-example)
    - [Seeder Example](#seeder-example)
- [Best Practices](#best-practices)

# Migration Commands

Schema migrations are handled entirely by the MikroORM CLI against `apps/api/mikro-orm.config.ts` — they do not go through `src/cli.ts` or the NestJS application context (that entry point only runs seed commands; see [Seeding](./seeding.md)).

## From Project Root (Turborepo)

```bash
# Migration operations
pnpm db:migrate:create        # Create a new migration
pnpm db:migrate:up            # Run pending migrations
pnpm db:migrate:down          # Rollback last migration
pnpm db:migrate:list          # List all migrations
pnpm db:migrate:check         # Check if migrations are needed
pnpm db:migrate:pending       # List pending migrations
pnpm db:migrate:fresh         # Drop database and run all migrations

# Schema operations
pnpm db:schema:create         # Create database schema
pnpm db:schema:drop           # Drop database schema
pnpm db:schema:update         # Update schema to match entities
pnpm db:schema:fresh          # Drop and recreate schema

# The fresh and drop commands refuse to run unless DATABASE_URL is a local
# Postgres (localhost, 127.0.0.1, ::1, or the compose service name) and
# APP_ENV is not production: see scripts/guard-local-database.ts.

# Utility operations
pnpm db:cache:clear           # Clear metadata cache
pnpm db:generate-entities     # Generate entities from an existing database
```

Each root script runs the matching `apps/api` script via `turbo run <script> --filter api`.

## From API Directory

```bash
cd apps/api

# Same commands without the 'db:' prefix
pnpm migration:create
pnpm migration:up
pnpm migration:down
pnpm schema:update
# ... etc
```

# Configuration

The MikroORM CLI is configured through `apps/api/mikro-orm.config.ts`:

```typescript
export default defineConfig({
    driver: PostgreSqlDriver,
    clientUrl: process.env.DATABASE_URL,

    // Entity discovery
    entities: ['dist/**/*.entity.js'],
    entitiesTs: ['src/**/*.entity.ts'],

    // Migration settings
    migrations: {
        path: './migrations',
        pathTs: './migrations',
        tableName: 'mikro_orm_migrations',
        fileName: (timestamp, name) =>
            `${timestamp}_${slugify(name || 'migration')}`,
        transactional: true,
        allOrNothing: true,
        emit: 'ts',
    },

    // Seeder settings (see Database Seeding (MikroORM CLI) below)
    seeder: {
        path: './dist/migration/seeds',
        pathTs: './src/migration/seeds',
        defaultSeeder: 'DatabaseSeeder',
        emit: 'ts',
    },

    // ...pool, logging, and metadata-cache settings vary by environment
});
```

Connection is a single `DATABASE_URL` (not per-field host/port/user/password variables). `DATABASE_SSL=true` turns on TLS and always verifies the server certificate. For a provider whose certificate is not publicly trusted, put its CA certificate (PEM, newlines may be escaped as `\n`) in `DATABASE_SSL_CA`.

# The Schema Snapshot

`apps/api/migrations/.snapshot-neondb.json` is the **`from` side of every migration diff**: `migration:create` and `migration:check` compare the entities against this file, never against your database. It is **hand-maintained** — patch the entries you changed, never regenerate it.

**`migration:up` rewrites it.** After running migrations MikroORM introspects the database it just migrated and overwrites the snapshot with the result. On a database that has drifted (hosted-edition tables, a half-migrated dev database, tables `apps/ai` created) the rewritten file no longer describes the open engine's schema. So:

```bash
pnpm migration:up
git checkout apps/api/migrations/.snapshot-neondb.json   # before committing anything else
```

Rules:

- **Never commit a regenerated snapshot.** When a migration of yours changes a table, edit that table's entry in the JSON by hand (a small script is fine) and check `git diff --stat` shows only the entries you meant to touch.
- **Keep MikroORM's formatting.** The file is generated output, not source — it is in `.prettierignore` so a formatter run cannot make it differ from what `migration:up` writes.
- **Entities, migrations and the snapshot must agree.** `migration:check` on a database built purely from `migration:up` has to print `No changes required`; `schema:update --dump` has to print `Schema is up-to-date`.
- **Tables with no entity are configured, not snapshotted.** `apps/ai` creates `rag_documents` / `rag_document_chunks` with raw SQL, so they are listed in `schemaGenerator.skipTables` in `mikro-orm.config.ts` and the schema diff ignores them. Add any new raw-SQL table there — do not hand-add it to the snapshot.

CI enforces this in `.github/workflows/test-api.yml`: it migrates an empty Postgres, runs `migration:check`, then `git diff --exit-code -- apps/api/migrations/`. A dirty tree there means the three sides have drifted.

# Creating Migrations

## Automatic Migration Generation

MikroORM can automatically generate migrations based on entity changes:

```bash
# Generate migration from entity changes
pnpm db:migrate:create

# Or from the API directory
pnpm migration:create
```

This analyzes your entities against the current database schema and creates a migration file with the necessary SQL changes.

## Manual Migration Creation

You can also create empty migrations for custom changes:

```bash
# Create an empty migration
pnpm db:migrate:create --blank

# With a custom name
pnpm db:migrate:create --name="add_user_indexes"
```

## Migration File Structure

Generated migrations are TypeScript files in the `apps/api/migrations/` directory, named `<timestamp>_<slug>.ts`:

```typescript
// 20240919123456_migration.ts
import { Migration } from '@mikro-orm/migrations';

export class Migration20240919123456 extends Migration {
    async up(): Promise<void> {
        this.addSql(
            'create table "users" ("id" uuid not null default gen_random_uuid(), "email" varchar(100) not null, "created_at" timestamptz not null default current_timestamp, constraint "users_pkey" primary key ("id"));'
        );
        this.addSql(
            'create unique index "users_email_unique" on "users" ("email");'
        );
    }

    async down(): Promise<void> {
        this.addSql('drop index "users_email_unique";');
        this.addSql('drop table "users";');
    }
}
```

# Running Migrations

## Execute Migrations

```bash
# Run all pending migrations
pnpm db:migrate:up

# Run up to (and including) a specific migration
pnpm db:migrate:up --to=Migration20240919123456

# Rollback last migration
pnpm db:migrate:down

# Rollback to a specific migration
pnpm db:migrate:down --to=Migration20240918120000
```

## Check Migration Status

```bash
# List all migrations with status
pnpm db:migrate:list

# Check if migrations are needed
pnpm db:migrate:check

# List pending migrations only
pnpm db:migrate:pending
```

## Fresh Database Setup

```bash
# Drop database and run all migrations
pnpm db:migrate:fresh

# Drop and recreate schema (faster for local development, skips history)
pnpm db:schema:fresh

# From apps/api: migration:fresh, then the seeds
pnpm migrate:fresh
```

Dropping the schema is the only way to clear the append-only `activities`
audit log (see [audit.md](./audit.md#immutability)), so these commands are for
local databases only and need the table owner.

## Locks on Busy Tables

`allOrNothing: true` runs every pending migration in **one** transaction, so
an `ACCESS EXCLUSIVE` lock taken by an early migration is held until the last
one commits, and every query on that table waits behind it. For a migration
that alters a hot table (`users`, `workspaces`, `activities`):

- Start it with `set local lock_timeout = '5s';`, so the deploy fails fast
  instead of queueing behind a long transaction while every request queues
  behind the deploy. Retry it at a quieter moment.
- Keep `ALTER TABLE` metadata-only: nullable columns or constant defaults, no
  type rewrites.
- Add CHECK and FOREIGN KEY constraints with `NOT VALID` when existing rows
  already satisfy them. New rows are still checked; only the scan of old rows
  is skipped. Do not `VALIDATE` inside a migration: under `allOrNothing` it
  would still run while the batch holds its locks.

Validating afterwards is optional. It takes only `SHARE UPDATE EXCLUSIVE`, so
reads and writes continue; run it once after the deploy if you want the
constraints marked validated:

```sql
ALTER TABLE activities VALIDATE CONSTRAINT activities_action_check;
ALTER TABLE activities VALIDATE CONSTRAINT activities_workspace_id_foreign;
ALTER TABLE activities VALIDATE CONSTRAINT activities_created_by_id_foreign;
ALTER TABLE activities VALIDATE CONSTRAINT activities_updated_by_id_foreign;
ALTER TABLE activities VALIDATE CONSTRAINT activities_deleted_by_id_foreign;
```

# Database Seeding (MikroORM CLI)

MikroORM ships a generic seeder CLI, configured in `mikro-orm.config.ts` above (`seeder.path`, `seeder.defaultSeeder`). It is scaffolding for MikroORM's own `Seeder` classes and is separate from — and currently unused by — this project's actual data seeding, which runs through the `nestjs-command` seed classes under `src/migration/seeds/` (see [Seeding](./seeding.md)).

The scaffolding commands still work if you choose to add a MikroORM-native seeder. Only `seeder:create` has a root-level alias — `seeder:run` must be run from the API directory:

```bash
# Create a new seeder class in seeder.pathTs
pnpm db:seed:create UserSeeder

# Run the configured default seeder (or --class to pick one)
cd apps/api
pnpm seeder:run
pnpm seeder:run --class="UserSeeder"
```

Note that `pnpm db:seed` (root) and `pnpm --filter api migrate:seed` are a different, unrelated command — they run this project's actual `nestjs-command` seeds (see [Seeding](./seeding.md)), not the MikroORM seeder above.

A generated seeder looks like:

```typescript
// UserSeeder.ts
import { EntityManager } from '@mikro-orm/core';
import { Seeder } from '@mikro-orm/seeder';

export class UserSeeder extends Seeder {
    async run(em: EntityManager): Promise<void> {
        // Insert rows with em.create(...) / em.persist(...); call em.flush() at the end.
    }
}
```

# Environment Configuration

Set these environment variables for the database connection:

```env
# PostgreSQL connection (single URL, not per-field host/port/user/password)
DATABASE_URL=postgresql://postgres:password@localhost:5432/eccho
DATABASE_SSL=false
DATABASE_DEBUG=true

# Application environment
NODE_ENV=development
APP_ENV=development  # cli.ts sets this to 'migration' while running seed commands
```

## Environment-Specific Behavior

- **Development** (`NODE_ENV !== 'production'`): query debug logging enabled, metadata cache disabled.
- **Production** (`NODE_ENV === 'production'`): query debug logging disabled, metadata cache enabled (file-backed).
- **Migration** (`APP_ENV === 'migration'`, set automatically while seed commands run): a larger connection pool (`max: 20`) tuned for bulk operations, versus the app's default pool (`max: 10`).

# Examples

## Migration Example

Creating a migration to add indexes to the User entity:

```typescript
// 20240919150000_migration.ts
import { Migration } from '@mikro-orm/migrations';

export class Migration20240919150000 extends Migration {
    async up(): Promise<void> {
        // Add index on email for faster lookups
        this.addSql('create index "users_email_index" on "users" ("email");');

        // Add composite index for soft-delete queries
        this.addSql(
            'create index "users_deleted_created_at_index" on "users" ("deleted", "created_at");'
        );

        // Add index on the role foreign key
        this.addSql(
            'create index "users_role_id_index" on "users" ("role_id");'
        );
    }

    async down(): Promise<void> {
        this.addSql('drop index "users_role_id_index";');
        this.addSql('drop index "users_deleted_created_at_index";');
        this.addSql('drop index "users_email_index";');
    }
}
```

## Seeder Example

A MikroORM-native seeder (see [Database Seeding (MikroORM CLI)](#database-seeding-mikroorm-cli)) with existence checks before writing:

```typescript
// RoleSeeder.ts
import { EntityManager } from '@mikro-orm/core';
import { Seeder } from '@mikro-orm/seeder';
import { RoleEntity } from '../src/modules/role/repository/entities/role.entity';

export class RoleSeeder extends Seeder {
    async run(em: EntityManager): Promise<void> {
        const roles = [
            { name: 'superadmin', permissions: ['*'] },
            {
                name: 'admin',
                permissions: ['user:read', 'user:write', 'role:read'],
            },
        ];

        for (const roleData of roles) {
            const existing = await em.findOne(RoleEntity, {
                name: roleData.name,
            });
            if (existing) continue;
            em.create(RoleEntity, roleData);
        }

        await em.flush();
    }
}
```

# Best Practices

## Migration Best Practices

1. **Review Generated Migrations**: always review auto-generated migrations before running them.
2. **Backup Before Migration**: always back up production databases before running migrations.
3. **Test Migrations**: test migrations in a staging environment first.
4. **Rollback Plan**: make sure every `up()` has a corresponding, working `down()`.

## Example Commands for Different Scenarios

```bash
# Development workflow
pnpm db:schema:update       # Update schema during development

# Production deployment
pnpm db:migrate:check       # Check if migrations are needed
pnpm db:migrate:up          # Run pending migrations

# Reset a local database
pnpm db:schema:fresh        # Drop and recreate schema
pnpm db:seed                # Repopulate with seed data — see Seeding
```
