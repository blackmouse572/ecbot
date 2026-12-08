"""Regression tests for searching RAG source labels.

Requires a live Postgres instance accessible via RAG_POSTGRES_URL or
POSTGRES_URL. Skipped automatically when neither env var is configured.
"""
from __future__ import annotations

import hashlib
from uuid import uuid4

import pytest

from eccho_ai.core.variables import AppVars


pytestmark = pytest.mark.integration


@pytest.fixture(autouse=True)
async def _fresh_pool():
    """The pool is a module singleton tied to the loop that opened it."""
    from eccho_ai.llm.retrievers import vector_store

    vector_store._POOL = None
    yield
    if vector_store._POOL is not None:
        await vector_store._POOL.close()
    vector_store._POOL = None


@pytest.mark.asyncio
async def test_full_text_search_matches_chunk_source_titles(pg_store_factory):
    store = pg_store_factory()
    chatbot_id = f"source-{uuid4()}"

    cases = [
        ("Refund policy", "refund-policy.txt", "refund policy"),
        ("Chính sách hoàn tiền", "Ch-nh-s-ch-ho-n-ti-n.txt", "chính sách hoàn tiền"),
    ]
    for index, (title, filename, query) in enumerate(cases):
        document_id = uuid4()
        content = f"Contact support for item {index} eligibility details."
        await store.create_document(
            document_id=document_id,
            source_filename=filename,
            local_path=f"/tmp/{filename}",
            mime_type="text/plain",
            content_hash=hashlib.sha256(content.encode()).hexdigest(),
            content_chars=len(content),
            chunk_size=512,
            chunk_overlap=50,
            embedding_model=AppVars.RAG_EMBEDDING_MODEL,
            metadata={
                "knowledge_item_id": f"item-source-search-{index}",
                "chatbot_ids": [chatbot_id],
            },
        )
        await store.replace_chunks(
            document_id=document_id,
            chunks=[content],
            embeddings=[[0.0] * AppVars.RAG_EMBEDDING_DIMENSION],
            metadatas=[
                {
                    "knowledge_item_id": f"item-source-search-{index}",
                    "chunk_index": 0,
                    "source": title,
                }
            ],
        )

        rows = await store.full_text_search_chunks(
            query=query,
            chatbot_id=chatbot_id,
            limit=5,
        )

        assert [row["content"] for row in rows] == [content]


async def _add_document(store, *, chatbot_id: str, title: str, content: str) -> None:
    document_id = uuid4()
    item_id = f"item-{document_id}"
    await store.create_document(
        document_id=document_id,
        source_filename=f"{title}.txt",
        local_path=f"/tmp/{title}.txt",
        mime_type="text/plain",
        content_hash=hashlib.sha256(content.encode()).hexdigest(),
        content_chars=len(content),
        chunk_size=512,
        chunk_overlap=50,
        embedding_model=AppVars.RAG_EMBEDDING_MODEL,
        metadata={"knowledge_item_id": item_id, "chatbot_ids": [chatbot_id]},
    )
    await store.replace_chunks(
        document_id=document_id,
        chunks=[content],
        embeddings=[[0.0] * AppVars.RAG_EMBEDDING_DIMENSION],
        metadatas=[{"knowledge_item_id": item_id, "chunk_index": 0, "source": title}],
    )


@pytest.mark.asyncio
async def test_full_text_search_matches_a_whole_customer_question(pg_store_factory):
    # Customers ask in full sentences, so most of their words are in no chunk.
    # Prod (Dec 2026): requiring every word returned nothing on 22 of 22 turns.
    store = pg_store_factory()
    chatbot_id = f"fts-{uuid4()}"
    refund = "Chính sách hoàn tiền: hoàn tiền trong 7 ngày nếu sản phẩm lỗi."
    hours = "Giờ mở cửa từ 8h đến 22h mỗi ngày, kể cả chủ nhật."
    await _add_document(store, chatbot_id=chatbot_id, title="Hoàn tiền", content=refund)
    await _add_document(store, chatbot_id=chatbot_id, title="Giờ mở cửa", content=hours)

    rows = await store.full_text_search_chunks(
        query="shop ơi cho mình hỏi chính sách hoàn tiền thế nào ạ",
        chatbot_id=chatbot_id,
        limit=5,
    )

    assert [row["content"] for row in rows] == [refund]
    assert 0 < rows[0]["fts_rank"] < 1


@pytest.mark.asyncio
@pytest.mark.parametrize("query", ["👍", "?", "..."])
async def test_full_text_search_without_words_finds_nothing(pg_store_factory, query):
    # Emoji or punctuation alone parse to an empty tsquery: no rows, no error,
    # so the vector lane still answers the turn.
    store = pg_store_factory()
    chatbot_id = f"fts-{uuid4()}"
    await _add_document(store, chatbot_id=chatbot_id, title="Giờ mở cửa", content="Mở cửa 8h.")

    assert await store.full_text_search_chunks(query=query, chatbot_id=chatbot_id, limit=5) == []


@pytest.mark.asyncio
async def test_stored_search_text_matches_the_fallback_expression(pg_store_factory):
    # The migration's generated column and the fallback used before it runs
    # must build the same text, or the search returns different rows.
    from eccho_ai.llm.retrievers import vector_store

    store = pg_store_factory()
    chatbot_id = f"fts-{uuid4()}"
    await _add_document(store, chatbot_id=chatbot_id, title="Hoàn tiền", content="Hoàn tiền trong 7 ngày.")
    await _add_document(store, chatbot_id=chatbot_id, title="Giờ mở cửa", content="Mở cửa 8h.")

    pool = await vector_store.get_pool()
    async with pool.acquire() as conn:
        differing = await conn.fetchval(
            f"""
            SELECT count(*)
            FROM rag.rag_document_chunks c
            JOIN rag.rag_documents d ON d.id = c.document_id
            WHERE d.metadata->'chatbot_ids' ? $1
                AND c.search_vector IS DISTINCT FROM
                    {vector_store._CHUNK_SEARCH_VECTOR_EXPRESSION}
            """,
            chatbot_id,
        )
        by_column, by_expression = [
            [
                (str(row["chunk_id"]), row["fts_rank"])
                for row in await conn.fetch(
                    vector_store._full_text_search_sql(search_vector),
                    "shop ơi hoàn tiền mấy ngày",
                    chatbot_id,
                    5,
                )
            ]
            for search_vector in (
                vector_store._CHUNK_SEARCH_VECTOR_COLUMN,
                vector_store._CHUNK_SEARCH_VECTOR_EXPRESSION,
            )
        ]

    assert differing == 0
    assert len(by_column) == 1
    assert by_column == by_expression
