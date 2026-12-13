"""An agent's "Câu hỏi thường gặp" item holds one question and answer per
paragraph. Each pair becomes its own chunk, so a search for one question
finds its answer alone instead of a 1,000-character mix of several."""

import pytest
from httpx import ASGITransport, AsyncClient

from eccho_ai.main import app
from eccho_ai.modules.rag.services import RAGIngestService

FAQ = (
    "Hỏi: Shop có giao hàng ra Phú Quốc không?\nĐáp: Có, qua GHTK, 3 đến 5 ngày.\n\n"
    "Hỏi: Có xuất hóa đơn VAT không?\nĐáp: Có, gửi mã số thuế cho shop.\n\n"
    "Hỏi: Đổi size được không?\nĐáp: Được trong 7 ngày."
)


class _Store:
    def __init__(self):
        self.chunks = None

    async def delete_by_knowledge_item(self, _id):
        return None

    async def create_document(self, **_kwargs):
        return None

    async def replace_chunks(self, **kwargs):
        self.chunks = kwargs["chunks"]


def _service(monkeypatch, tmp_path):
    store = _Store()
    service = RAGIngestService(store=store, embedder=object())

    async def embed(texts):
        return [[0.0] * service.embedding_dimension for _ in texts], None

    monkeypatch.setattr(service, "_embed_documents", embed)
    monkeypatch.setattr(service, "_validate_embeddings", lambda *_a, **_k: None)
    monkeypatch.setattr(
        service,
        "_save_text_document",
        lambda text, *, document_id, filename: tmp_path / filename,
    )
    return service, store


@pytest.mark.asyncio
async def test_each_faq_pair_is_its_own_chunk(monkeypatch, tmp_path):
    service, store = _service(monkeypatch, tmp_path)

    result = await service.ingest_text(
        knowledge_item_id="item-1", text=FAQ, title="Câu hỏi thường gặp", faq=True
    )

    assert result.chunk_count == 3
    assert store.chunks[1] == "Hỏi: Có xuất hóa đơn VAT không?\nĐáp: Có, gửi mã số thuế cho shop."


@pytest.mark.asyncio
async def test_plain_text_still_packs_paragraphs_together(monkeypatch, tmp_path):
    service, store = _service(monkeypatch, tmp_path)

    result = await service.ingest_text(
        knowledge_item_id="item-1", text=FAQ, title="Ghi chú"
    )

    assert result.chunk_count == 1


@pytest.mark.asyncio
async def test_the_endpoint_passes_the_faq_flag(monkeypatch):
    seen = {}

    async def fake_ingest_text(**kwargs):
        from eccho_ai.modules.rag.models import RAGIngestResponse

        seen.update(kwargs)
        return RAGIngestResponse(
            document_id="00000000-0000-0000-0000-000000000001",
            filename="faq.txt", stored_path="/tmp/faq.txt", mime_type="text/plain",
            content_chars=42, chunk_count=3, chunk_size=1000, chunk_overlap=150,
            embedding_model="gemini-embedding-001", embedding_dimension=768,
        )

    monkeypatch.setattr(
        "eccho_ai.modules.rag.routers.rag_ingest_service.ingest_text", fake_ingest_text
    )
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
        headers={"X-Internal-Token": "test-internal-token"},
    ) as ac:
        resp = await ac.post("/api/rag/ingest/text", json={
            "knowledge_item_id": "item-1", "text": FAQ, "title": "FAQ", "faq": True,
        })

    assert resp.status_code == 200
    assert seen["faq"] is True
