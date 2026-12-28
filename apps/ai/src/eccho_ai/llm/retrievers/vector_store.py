from datetime import datetime
from typing import Any
from uuid import UUID, uuid4
import asyncio
import json
import re

import asyncpg

from eccho_ai.core.variables import AppVars


_MEDIA_COLUMNS = (
    "m.knowledge_item_id, m.title, m.description, m.url, m.mime_type, k.attachment_size AS size"
)


def _sendable_media(chatbot_param: str) -> str:
    """FROM/WHERE for a chatbot's sendable media. The item row decides, so no
    status has to be copied onto rag_media."""
    return f"""
    FROM rag.rag_media m
    JOIN public.knowledge_base_items k ON k.id::text = m.knowledge_item_id
    WHERE m.chatbot_ids @> ARRAY[{chatbot_param}]::text[]
        AND k.status = 'COMPLETED' AND NOT k.deleted
    """


_POOL: asyncpg.Pool | None = None
_POOL_LOCK = asyncio.Lock()


async def get_pool() -> asyncpg.Pool:
    global _POOL
    if _POOL is None:
        async with _POOL_LOCK:
            if _POOL is None:
                _POOL = await asyncpg.create_pool(
                    dsn=_asyncpg_dsn(),
                    min_size=1,
                    max_size=10,
                    # No connect-time search_path: Neon's pooler drops it, so
                    # every query names its table as `rag.<table>`.
                )
    return _POOL


# Searchable text of a chunk: its source label (the raw title, not only the
# sanitized filename) and its content. The API migration
# 20261208180000_rag_chunk_search_vector stores it as a generated column, so a
# search no longer parses every chunk of the chatbot (30 ms for 200 chunks).
_CHUNK_SEARCH_VECTOR_COLUMN = "c.search_vector"
_CHUNK_SEARCH_VECTOR_EXPRESSION = (
    "to_tsvector('simple', coalesce(c.metadata->>'source', '') || ' ' || c.content)"
)


def _full_text_search_sql(search_vector: str) -> str:
    """Chunks sharing any word with the query, most words first.

    Any word, not every word: customers ask in whole sentences, and requiring
    all of them matched nothing on prod (22 of 22 turns, Dec 2026). The tsquery
    comes from plainto_tsquery, which quotes each word, so joining with `|`
    stays a valid query whatever the customer typed. Rank normalization 32
    keeps fts_rank below 1, on the same scale as similarity in hybrid ranking.
    """
    return f"""
        WITH q AS (
            SELECT replace(
                plainto_tsquery('simple', $1)::text, ' & ', ' | '
            )::tsquery AS query
        )
        SELECT
            c.id AS chunk_id,
            c.document_id,
            c.chunk_index,
            c.content,
            c.content_chars,
            c.metadata AS chunk_metadata,
            d.source_filename AS filename,
            d.local_path AS stored_path,
            d.metadata AS document_metadata,
            d.created_at AS document_created_at,
            ts_rank_cd({search_vector}, q.query, 32) AS fts_rank
        FROM rag.rag_document_chunks c
        JOIN rag.rag_documents d ON d.id = c.document_id
        CROSS JOIN q
        WHERE
            d.status = 'COMPLETED'
            AND (d.metadata->'chatbot_ids' ? $2 OR d.metadata->>'chatbot_id' = $2)
            AND {search_vector} @@ q.query
        ORDER BY fts_rank DESC, c.chunk_index ASC
        LIMIT $3
    """


_SQLALCHEMY_DRIVER_PREFIX = re.compile(r"^postgresql\+asyncpg://")
_SSL_QUERY_PARAM = re.compile(r"([?&])ssl=")


def _asyncpg_dsn() -> str:
    """Raw asyncpg DSN derived from the SQLAlchemy-style settings URL.

    Drops the `+asyncpg` driver suffix and turns `ssl=` back into libpq's
    `sslmode=`: variables.py rewrites sslmode -> ssl for the SQLAlchemy engine,
    but asyncpg only knows `sslmode` and would forward `ssl` to the server as an
    unknown configuration parameter.
    """
    secret = AppVars.RAG_POSTGRES_URL or AppVars.POSTGRES_URL
    plain = _SQLALCHEMY_DRIVER_PREFIX.sub("postgresql://", secret.get_secret_value())
    return _SSL_QUERY_PARAM.sub(r"\1sslmode=", plain)


def _vector_literal(values: list[float]) -> str:
    return "[" + ",".join(str(float(value)) for value in values) + "]"


def _jsonb_dict(value: Any) -> dict[str, Any]:
    if value is None:
        return {}
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        loaded = json.loads(value)
        if isinstance(loaded, dict):
            return loaded
        return {"value": loaded}
    return dict(value)


def _chunk_row(row: asyncpg.Record) -> dict[str, Any]:
    data = dict(row)
    data["chunk_metadata"] = _jsonb_dict(row["chunk_metadata"])
    data["document_metadata"] = _jsonb_dict(row["document_metadata"])
    return data


class PgVectorStore:
    # The `rag` schema and its tables come from the API's migrations
    # (apps/api/migrations/*_create_rag_schema.ts). Nothing here runs DDL.
    def __init__(self, *, embedding_dimension: int):
        self.embedding_dimension = embedding_dimension

    async def create_document(
        self,
        *,
        document_id: UUID,
        source_filename: str,
        local_path: str,
        mime_type: str | None,
        content_hash: str,
        content_chars: int,
        chunk_size: int,
        chunk_overlap: int,
        embedding_model: str,
        metadata: dict[str, Any],
    ) -> None:
        pool = await get_pool()
        async with pool.acquire() as conn:
            await conn.execute(
                """
                INSERT INTO rag.rag_documents (
                    id, source_filename, local_path, mime_type, content_hash,
                    content_chars, chunk_size, chunk_overlap, embedding_model,
                    embedding_dimension, status, metadata
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PROCESSING', $11::jsonb)
                """,
                document_id,
                source_filename,
                local_path,
                mime_type,
                content_hash,
                content_chars,
                chunk_size,
                chunk_overlap,
                embedding_model,
                self.embedding_dimension,
                json.dumps(metadata),
            )

    async def replace_chunks(
        self,
        *,
        document_id: UUID,
        chunks: list[str],
        embeddings: list[list[float]],
        metadatas: list[dict[str, Any]],
    ) -> None:
        pool = await get_pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute(
                    "DELETE FROM rag.rag_document_chunks WHERE document_id = $1",
                    document_id,
                )
                await conn.executemany(
                    """
                    INSERT INTO rag.rag_document_chunks (
                        id, document_id, chunk_index, content, content_chars, embedding, metadata
                    )
                    VALUES ($1, $2, $3, $4, $5, $6::public.vector, $7::jsonb)
                    """,
                    [
                        (
                            uuid4(),
                            document_id,
                            index,
                            chunk,
                            len(chunk),
                            _vector_literal(embedding),
                            json.dumps(metadatas[index]),
                        )
                        for index, (chunk, embedding) in enumerate(zip(chunks, embeddings))
                    ],
                )
                await conn.execute(
                    """
                    UPDATE rag.rag_documents
                    SET chunk_count = $2, status = 'COMPLETED', error_message = NULL, updated_at = now()
                    WHERE id = $1
                    """,
                    document_id,
                    len(chunks),
                )

    async def mark_failed(self, *, document_id: UUID, error_message: str) -> None:
        pool = await get_pool()
        async with pool.acquire() as conn:
            await conn.execute(
                """
                UPDATE rag.rag_documents
                SET status = 'FAILED', error_message = $2, updated_at = now()
                WHERE id = $1
                """,
                document_id,
                error_message,
            )

    async def delete_by_knowledge_item(self, knowledge_item_id: str) -> int:
        """Delete all documents whose metadata.knowledge_item_id matches.

        Chunks are removed via ON DELETE CASCADE.
        Returns the number of document rows deleted.
        """
        pool = await get_pool()
        async with pool.acquire() as conn:
            result = await conn.execute(
                "DELETE FROM rag.rag_documents WHERE metadata->>'knowledge_item_id' = $1",
                knowledge_item_id,
            )
            # asyncpg returns e.g. "DELETE 1"
            return int(result.split()[-1]) if result else 0

    async def document_ids_for_item(self, knowledge_item_id: str) -> list[UUID]:
        """Ids of the documents an item has now, so an update can drop exactly these."""
        pool = await get_pool()
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT id FROM rag.rag_documents WHERE metadata->>'knowledge_item_id' = $1",
                knowledge_item_id,
            )
        return [row["id"] for row in rows]

    async def delete_documents(self, document_ids: list[UUID]) -> int:
        """Delete these documents (chunks cascade). Returns the rows deleted."""
        if not document_ids:
            return 0
        pool = await get_pool()
        async with pool.acquire() as conn:
            result = await conn.execute(
                "DELETE FROM rag.rag_documents WHERE id = ANY($1::uuid[])",
                document_ids,
            )
            return int(result.split()[-1]) if result else 0

    async def update_chatbot_links(self, knowledge_item_id: str, chatbot_ids: list[str]) -> int:
        pool = await get_pool()
        async with pool.acquire() as conn:
            result = await conn.execute(
                """
                UPDATE rag.rag_documents
                SET metadata = jsonb_set(metadata, '{chatbot_ids}', $2::jsonb, true),
                    updated_at = now()
                WHERE metadata->>'knowledge_item_id' = $1
                """,
                knowledge_item_id,
                json.dumps(chatbot_ids),
            )
            return int(result.split()[-1]) if result else 0

    async def upsert_media(
        self,
        *,
        knowledge_item_id: str,
        chatbot_ids: list[str],
        title: str,
        description: str,
        url: str,
        mime_type: str,
        embedding: list[float],
    ) -> None:
        """One row per media item; re-ingesting the item replaces it."""
        pool = await get_pool()
        async with pool.acquire() as conn:
            await conn.execute(
                """
                INSERT INTO rag.rag_media (
                    id, knowledge_item_id, chatbot_ids, title, description, url, mime_type, embedding
                )
                VALUES ($1, $2, $3::text[], $4, $5, $6, $7, $8::public.vector)
                ON CONFLICT (knowledge_item_id) DO UPDATE SET
                    chatbot_ids = EXCLUDED.chatbot_ids,
                    title = EXCLUDED.title,
                    description = EXCLUDED.description,
                    url = EXCLUDED.url,
                    mime_type = EXCLUDED.mime_type,
                    embedding = EXCLUDED.embedding,
                    updated_at = now()
                """,
                uuid4(),
                knowledge_item_id,
                chatbot_ids,
                title,
                description,
                url,
                mime_type,
                _vector_literal(embedding),
            )

    async def delete_media_by_knowledge_item(self, knowledge_item_id: str) -> int:
        pool = await get_pool()
        async with pool.acquire() as conn:
            result = await conn.execute(
                "DELETE FROM rag.rag_media WHERE knowledge_item_id = $1", knowledge_item_id
            )
            return int(result.split()[-1]) if result else 0

    async def update_media_chatbot_links(self, knowledge_item_id: str, chatbot_ids: list[str]) -> int:
        pool = await get_pool()
        async with pool.acquire() as conn:
            result = await conn.execute(
                """
                UPDATE rag.rag_media SET chatbot_ids = $2::text[], updated_at = now()
                WHERE knowledge_item_id = $1
                """,
                knowledge_item_id,
                chatbot_ids,
            )
            return int(result.split()[-1]) if result else 0

    async def search_media(
        self, *, embedding: list[float], chatbot_id: str, limit: int
    ) -> list[dict[str, Any]]:
        """The chatbot's sendable media, nearest to the query first. Only items
        that finished processing and were not deleted: a failed or unfinished
        upload is never offered to the agent."""
        pool = await get_pool()
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                f"""
                SELECT {_MEDIA_COLUMNS}, m.embedding <=> $1::public.vector AS distance
                {_sendable_media("$2")}
                ORDER BY m.embedding <=> $1::public.vector
                LIMIT $3
                """,
                _vector_literal(embedding),
                chatbot_id,
                limit,
            )
            return [dict(row) for row in rows]

    async def has_media(self, *, chatbot_id: str) -> bool:
        pool = await get_pool()
        async with pool.acquire() as conn:
            return bool(await conn.fetchval(
                f"SELECT EXISTS (SELECT 1 {_sendable_media('$1')})", chatbot_id
            ))

    async def get_media(self, *, chatbot_id: str, knowledge_item_id: str) -> dict[str, Any] | None:
        """One sendable media item of the chatbot, or None."""
        pool = await get_pool()
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                f"SELECT {_MEDIA_COLUMNS} {_sendable_media('$2')} AND m.knowledge_item_id = $1",
                knowledge_item_id,
                chatbot_id,
            )
            return dict(row) if row else None

    async def list_documents(self, *, limit: int = 20) -> list[dict[str, Any]]:
        pool = await get_pool()
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                """
                SELECT
                    id,
                    source_filename AS filename,
                    local_path AS stored_path,
                    mime_type,
                    content_chars,
                    chunk_count,
                    chunk_size,
                    chunk_overlap,
                    embedding_model,
                    embedding_dimension,
                    status,
                    error_message,
                    metadata,
                    created_at
                FROM rag.rag_documents
                ORDER BY created_at DESC
                LIMIT $1
                """,
                limit,
            )
            return [
                {
                    **dict(row),
                    "metadata": _jsonb_dict(row["metadata"]),
                    "created_at": row["created_at"] or datetime.now(),
                }
                for row in rows
            ]

    async def similarity_search_chunks(
        self,
        *,
        embedding: list[float],
        chatbot_id: str,
        limit: int,
    ) -> list[dict[str, Any]]:
        pool = await get_pool()
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                """
                SELECT
                    c.id AS chunk_id,
                    c.document_id,
                    c.chunk_index,
                    c.content,
                    c.content_chars,
                    c.metadata AS chunk_metadata,
                    d.source_filename AS filename,
                    d.local_path AS stored_path,
                    d.metadata AS document_metadata,
                    d.created_at AS document_created_at,
                    c.embedding <=> $1::public.vector AS distance
                FROM rag.rag_document_chunks c
                JOIN rag.rag_documents d ON d.id = c.document_id
                WHERE
                    d.status = 'COMPLETED'
                    AND (d.metadata->'chatbot_ids' ? $2 OR d.metadata->>'chatbot_id' = $2)
                ORDER BY c.embedding <=> $1::public.vector
                LIMIT $3
                """,
                _vector_literal(embedding),
                chatbot_id,
                limit,
            )
            return [_chunk_row(row) for row in rows]

    async def count_completed_documents(self, *, chatbot_id: str) -> int:
        pool = await get_pool()
        async with pool.acquire() as conn:
            return await conn.fetchval(
                """
                SELECT COUNT(*)
                FROM rag.rag_documents
                WHERE status = 'COMPLETED'
                    AND (metadata->'chatbot_ids' ? $1 OR metadata->>'chatbot_id' = $1)
                """,
                chatbot_id,
            )

    async def small_knowledge_chunks(self, *, chatbot_id: str, max_chars: int) -> list[dict[str, Any]] | None:
        """Every chunk of the chatbot's completed documents, oldest document
        first and in chunk order, or None when together they exceed `max_chars`."""
        pool = await get_pool()
        async with pool.acquire() as conn:
            total = await conn.fetchval(
                """
                SELECT COALESCE(SUM(c.content_chars), 0)
                FROM rag.rag_document_chunks c
                JOIN rag.rag_documents d ON d.id = c.document_id
                WHERE
                    d.status = 'COMPLETED'
                    AND (d.metadata->'chatbot_ids' ? $1 OR d.metadata->>'chatbot_id' = $1)
                """,
                chatbot_id,
            )
            if total > max_chars:
                return None
            rows = await conn.fetch(
                """
                SELECT
                    c.id AS chunk_id,
                    c.document_id,
                    c.chunk_index,
                    c.content,
                    c.content_chars,
                    c.metadata AS chunk_metadata,
                    d.source_filename AS filename,
                    d.local_path AS stored_path,
                    d.metadata AS document_metadata,
                    d.created_at AS document_created_at
                FROM rag.rag_document_chunks c
                JOIN rag.rag_documents d ON d.id = c.document_id
                WHERE
                    d.status = 'COMPLETED'
                    AND (d.metadata->'chatbot_ids' ? $1 OR d.metadata->>'chatbot_id' = $1)
                ORDER BY d.created_at, c.document_id, c.chunk_index
                """,
                chatbot_id,
            )
            return [_chunk_row(row) for row in rows]

    async def full_text_search_chunks(
        self,
        *,
        query: str,
        chatbot_id: str,
        limit: int,
    ) -> list[dict[str, Any]]:
        pool = await get_pool()
        async with pool.acquire() as conn:
            try:
                rows = await conn.fetch(
                    _full_text_search_sql(_CHUNK_SEARCH_VECTOR_COLUMN),
                    query,
                    chatbot_id,
                    limit,
                )
            except asyncpg.UndefinedColumnError:
                # The API migration adding the column has not run yet (the AI
                # service can deploy first, or a self-hosted database is behind).
                rows = await conn.fetch(
                    _full_text_search_sql(_CHUNK_SEARCH_VECTOR_EXPRESSION),
                    query,
                    chatbot_id,
                    limit,
                )
            return [_chunk_row(row) for row in rows]
