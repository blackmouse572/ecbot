import { Migration20261221090000_grant_integration_permission } from '../../migrations/20261221090000_grant_integration_permission';

type MigrationHarness = {
    addSql: (sql: string) => void;
    up: () => Promise<void>;
    down: () => Promise<void>;
};

const runMigration = async (method: 'up' | 'down') => {
    const sql: string[] = [];
    const migration = Object.create(
        Migration20261221090000_grant_integration_permission.prototype
    ) as MigrationHarness;
    migration.addSql = statement => sql.push(statement);

    await migration[method]();

    return sql.join('\n');
};

describe('Migration20261221090000_grant_integration_permission', () => {
    it('grants INTEGRATION only to owner roles and workspace Manager roles, once', async () => {
        const sql = await runMigration('up');

        expect(sql).toContain(`"type" = 'WORKSPACE_OWNER'`);
        expect(sql).toContain(
            `"type" = 'WORKSPACE_MEMBER' and "name" = 'Manager' and "workspace_id" is not null`
        );
        expect(sql).toContain(`"permissions" || '[{"subject":"INTEGRATION"`);
        expect(sql).toContain(`not exists`);
        expect(sql).toContain(`p->>'subject' = 'INTEGRATION'`);
    });

    it('adds INTEGRATION to the activity subject check after CLIENT_CREDENTIAL', async () => {
        const sql = await runMigration('up');

        expect(sql).toContain(`'CLIENT_CREDENTIAL', 'INTEGRATION', 'SKILL'`);
    });

    it('removes only INTEGRATION on rollback and restores the old check', async () => {
        const sql = await runMigration('down');

        expect(sql).toContain(`p->>'subject' <> 'INTEGRATION'`);
        expect(sql).toContain(`'CLIENT_CREDENTIAL', 'SKILL'`);
        expect(sql).not.toContain(`'INTEGRATION',`);
    });
});
