"""The cross-encoder runs on the AI service's one vCPU: on prod a knowledge
search took 14 s (median), all but 1 to 2 s of it in reranking, up to 48
merged candidates of ~850 characters each (2026-12-29)."""
from __future__ import annotations

import sys
import types

import pytest

from eccho_ai.core.variables import AppVars
from eccho_ai.llm.retrievers import retrieval
from eccho_ai.llm.retrievers.retrieval import RAGRetrievalService, _embed_query_cached


def _row(n: int) -> dict:
    return {
        "chunk_id": f"c-{n}",
        "document_id": "doc-1",
        "filename": "menu.txt",
        "chunk_index": n,
        "content": f"content {n}",
        "distance": (n + 1) / 100,
        "document_metadata": {},
    }


class _Store:
    async def count_completed_documents(self, *, chatbot_id):
        return 1

    async def small_knowledge_chunks(self, *, chatbot_id, max_chars):
        return None

    async def has_media(self, *, chatbot_id):
        return False

    async def search_media(self, **_kw):
        return []

    async def similarity_search_chunks(self, **_kw):
        return [_row(n) for n in range(30)]

    async def full_text_search_chunks(self, **_kw):
        return []


class _Embedder:
    async def aembed_query(self, query):
        return [0.1, 0.2]


@pytest.fixture(autouse=True)
def _setup(monkeypatch):
    monkeypatch.setattr(AppVars, "RAG_RERANK_ENABLED", True)
    monkeypatch.setattr(AppVars, "RAG_RETRIEVAL_ENABLED", True)
    monkeypatch.setattr(AppVars, "RAG_RETRIEVAL_MIN_SCORE", 0.0)
    _embed_query_cached.cache_clear()


async def test_only_the_best_candidates_are_reranked(monkeypatch):
    scored: list[str] = []

    def _score(*, chunks, **_kw):
        scored.extend(chunk.chunk_id for chunk in chunks)
        # Reverse the hybrid order: the cross-encoder still has the last word.
        return [float(i) for i in range(len(chunks))]

    monkeypatch.setattr(retrieval, "_score_with_cross_encoder", _score)
    service = RAGRetrievalService(store=_Store(), embedder=_Embedder())

    result = await service.retrieve(chatbot_id="bot", query="cua gạch giá?")

    assert AppVars.RAG_RERANK_MAX_CANDIDATES == 16
    assert scored == [f"c-{n}" for n in range(16)]
    assert result.chunks[0].chunk_id == "c-15"


def test_the_cross_encoder_uses_one_thread(monkeypatch):
    """Torch sizes its pool to the cores it sees, not Cloud Run's 1 vCPU."""
    threads: list[int] = []
    monkeypatch.setitem(
        sys.modules, "torch", types.SimpleNamespace(set_num_threads=threads.append)
    )
    monkeypatch.setitem(
        sys.modules,
        "sentence_transformers",
        types.SimpleNamespace(CrossEncoder=lambda name: f"model {name}"),
    )
    retrieval._load_cross_encoder.cache_clear()

    assert retrieval._load_cross_encoder("m") == "model m"
    assert threads == [AppVars.RAG_RERANK_THREADS] == [1]
    retrieval._load_cross_encoder.cache_clear()
