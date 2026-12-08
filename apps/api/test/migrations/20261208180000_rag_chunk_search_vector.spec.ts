import { Migration20261208180000_rag_chunk_search_vector } from '../../migrations/20261208180000_rag_chunk_search_vector';

type MigrationHarness = {
    addSql: (sql: string) => void;
    up: () => Promise<void>;
    down: () => Promise<void>;
};

const runMigration = async (method: 'up' | 'down') => {
    const sql: string[] = [];
    const migration = Object.create(
        Migration20261208180000_rag_chunk_search_vector.prototype
    ) as MigrationHarness;
    migration.addSql = statement => sql.push(statement);

    await migration[method]();

    return sql.join('\n');
};

describe('Migration20261208180000_rag_chunk_search_vector', () => {
    // apps/ai searches `c.search_vector` and builds the same text when the
    // column is missing (vector_store.py), so both must stay in step.
    it('stores the searchable text of each chunk as a generated column', async () => {
        const sql = (await runMigration('up')).replace(/\s+/g, ' ');

        expect(sql).toContain(
            'alter table "rag"."rag_document_chunks" add column if not exists "search_vector" tsvector generated always as'
        );
        expect(sql).toContain(
            "to_tsvector('simple', coalesce(\"metadata\"->>'source', '') || ' ' || \"content\")"
        );
        expect(sql).toContain('stored');
    });

    it('drops only the derived column on rollback', async () => {
        expect((await runMigration('down')).replace(/\s+/g, ' ')).toBe(
            'alter table "rag"."rag_document_chunks" drop column if exists "search_vector";'
        );
    });
});
