import { Migration } from '@mikro-orm/migrations';

// Keyword search over knowledge chunks (apps/ai `full_text_search_chunks`)
// parsed every chunk of the chatbot on each turn: 30 ms for a 200-chunk
// document on prod (Dec 2026). The parsed text is now stored once per chunk.
// Hand-written because MikroORM ignores the `rag` schema (mikro-orm.config.ts).
// No index: the search first narrows to the chatbot's documents, so a GIN
// index would not be scanned at this size.
export class Migration20261208180000_rag_chunk_search_vector extends Migration {
    override async up(): Promise<void> {
        this.addSql(`
            alter table "rag"."rag_document_chunks"
                add column if not exists "search_vector" tsvector
                generated always as (
                    to_tsvector('simple', coalesce("metadata"->>'source', '') || ' ' || "content")
                ) stored;
        `);
    }

    override async down(): Promise<void> {
        this.addSql(
            `alter table "rag"."rag_document_chunks" drop column if exists "search_vector";`
        );
    }
}
