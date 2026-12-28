"""Website items: the owner picks how many pages to read, and the API keeps
what was read (page count, title, a preview) so the owner can check it."""

from types import SimpleNamespace

import pytest

from eccho_ai.llm.retrievers.safe_fetch import EgressBlockedError
from eccho_ai.modules.rag.services import RAGIngestService


class _Store:
    def __init__(self):
        self.chunk_metadatas = []

    async def delete_by_knowledge_item(self, _id, **_kwargs):
        return None

    async def document_ids_for_item(self, _id):
        return ["old-doc"]

    async def delete_documents(self, ids):
        self.deleted = [*getattr(self, "deleted", []), *ids]
        return len(ids)

    async def mark_failed(self, **_kwargs):
        return None

    async def create_document(self, **_kwargs):
        return None

    async def replace_chunks(self, **kwargs):
        self.chunk_metadatas = kwargs["metadatas"]

    async def mark_ready(self, **_kwargs):
        return None


def _page(url, title, markdown):
    return SimpleNamespace(
        markdown=markdown,
        metadata={"url": url, "source_url": url, "title": title},
    )


@pytest.fixture
def service(monkeypatch, tmp_path):
    store = _Store()
    svc = RAGIngestService(store=store, embedder=object())

    async def embed(texts):
        return [[0.0] * svc.embedding_dimension for _ in texts], None

    async def public(url):
        if "169.254" in url:
            raise EgressBlockedError("private")

    monkeypatch.setattr(svc, "_embed_documents", embed)
    monkeypatch.setattr(svc, "_validate_embeddings", lambda *_a, **_k: None)
    monkeypatch.setattr(svc, "_save_text_document", lambda text, *, document_id, filename: tmp_path / filename)
    monkeypatch.setattr("eccho_ai.modules.rag.services.assert_public_url", public)
    monkeypatch.setattr("eccho_ai.modules.rag.services.AppVars.FIRECRAWL_API_KEY", SimpleNamespace(get_secret_value=lambda: "fc-key"))
    return svc


async def test_one_page_scrapes_only_that_page(monkeypatch, service):
    monkeypatch.setattr(service, "_scrape_url", lambda **_: _page("https://shop.vn/", "Shop", "# Shop\n\nÁo thun 199k"))
    monkeypatch.setattr(service, "_crawl_site", lambda **_: pytest.fail("must not crawl for one page"))

    result = await service.ingest_url(url="https://shop.vn/", knowledge_item_id="item-1", max_pages=1)

    assert result.pages_crawled == 1
    assert result.page_title == "Shop"
    assert result.preview.startswith("# Shop")


async def test_several_pages_crawl_the_site_up_to_the_limit(monkeypatch, service):
    calls = {}

    def crawl(**kwargs):
        calls.update(kwargs)
        return [
            _page("https://shop.vn/", "Shop", "# Shop\n\nÁo thun 199k"),
            _page("https://shop.vn/doi-tra", "Đổi trả", "Đổi trả trong 7 ngày"),
            _page("https://shop.vn/empty", "Empty", "   "),
        ]

    monkeypatch.setattr(service, "_crawl_site", crawl)
    monkeypatch.setattr(service, "_scrape_url", lambda **_: pytest.fail("must crawl, not scrape"))

    result = await service.ingest_url(url="https://shop.vn/", knowledge_item_id="item-1", max_pages=5)

    assert calls["limit"] == 5
    assert calls["url"] == "https://shop.vn/"
    assert result.pages_crawled == 2
    assert result.page_title == "Shop"
    assert "Đổi trả trong 7 ngày" in result.preview
    # Each chunk names the page it came from, not just the start page.
    sources = {m["source"] for m in service.store.chunk_metadatas}
    assert sources == {"https://shop.vn/", "https://shop.vn/doi-tra"}


async def test_preview_is_cut_short(monkeypatch, service):
    monkeypatch.setattr(service, "_scrape_url", lambda **_: _page("https://shop.vn/", "Shop", "a " * 5000))

    result = await service.ingest_url(url="https://shop.vn/", knowledge_item_id="item-1")

    assert len(result.preview) <= 2001


async def test_images_keep_their_alt_text_and_address(monkeypatch, service):
    markdown = "# Shop\n\n![Áo Phao Nữ Siêu Nhẹ](https://cdn.shop.vn/ao-phao.jpg)\n\n399.200đ"
    monkeypatch.setattr(service, "_scrape_url", lambda **_: _page("https://shop.vn/", "Shop", markdown))

    result = await service.ingest_url(url="https://shop.vn/", knowledge_item_id="item-1")

    assert "![Áo Phao Nữ Siêu Nhẹ](https://cdn.shop.vn/ao-phao.jpg)" in result.preview


async def test_the_entered_page_gives_the_title_and_leads_the_preview(monkeypatch, service):
    monkeypatch.setattr(
        service,
        "_crawl_site",
        lambda **_: [
            _page("https://shop.vn/doi-tra", "Đổi trả", "Đổi trả trong 7 ngày"),
            _page("https://shop.vn/", "Shop", "# Shop"),
        ],
    )

    result = await service.ingest_url(url="https://shop.vn/", knowledge_item_id="item-1", max_pages=5)

    assert result.page_title == "Shop"
    assert result.preview.startswith("# Shop")


async def test_crawl_reads_pdfs_like_a_single_page(monkeypatch, service):
    calls = {}

    def crawl(**kwargs):
        calls.update(kwargs)
        return [_page("https://shop.vn/", "Shop", "# Shop")]

    monkeypatch.setattr(service, "_crawl_site", crawl)

    await service.ingest_url(url="https://shop.vn/", knowledge_item_id="item-1", max_pages=5)

    assert calls["parsers"] == ["pdf"]


async def test_crawled_links_to_private_addresses_are_dropped(monkeypatch, service):
    monkeypatch.setattr(
        service,
        "_crawl_site",
        lambda **_: [
            _page("https://shop.vn/", "Shop", "# Shop"),
            _page("http://169.254.169.254/latest/meta-data/", "meta", "secret-token"),
        ],
    )

    result = await service.ingest_url(url="https://shop.vn/", knowledge_item_id="item-1", max_pages=5)

    assert result.pages_crawled == 1
    assert "secret-token" not in result.preview


async def test_a_google_link_is_read_from_its_export_not_scraped(monkeypatch, service):
    from langchain_core.documents import Document

    from eccho_ai.modules.rag.links import LinkContent, LinkPart

    async def read_link(url, *, chunk_size):
        assert url.startswith("https://docs.google.com/spreadsheets/d/")
        return LinkContent(
            provider="google_sheets",
            title="Bảng giá",
            text="Trang tính: Menu\nTên: Bánh kem | Giá: 320000",
            documents=[Document(page_content="Trang tính: Menu\nTên: Bánh kem | Giá: 320000", metadata={"sheet": "Menu"})],
            parts=[LinkPart(name="Menu", rows=1)],
        )

    monkeypatch.setattr("eccho_ai.modules.rag.services.read_link", read_link)
    monkeypatch.setattr(service, "_scrape_url", lambda **_: pytest.fail("must not scrape a Google link"))

    result = await service.ingest_url(
        url="https://docs.google.com/spreadsheets/d/1Kq8vR2mXo7d/edit", knowledge_item_id="item-1"
    )

    assert result.pages_crawled == 0  # read like a file: no pages to charge
    assert result.page_title == "Bảng giá"
    assert result.link == {
        "provider": "google_sheets",
        "title": "Bảng giá",
        "parts": [{"name": "Menu", "rows": 1}],
        "rows": 1,
        "words": 9,
    }
    assert result.content_hash
    assert service.store.chunk_metadatas[0]["sheet"] == "Menu"


async def test_an_unchanged_google_file_keeps_its_copy(monkeypatch, service):
    import hashlib

    from langchain_core.documents import Document

    from eccho_ai.modules.rag.links import LinkContent

    text = "Chính sách đổi trả"

    async def read_link(url, *, chunk_size):
        return LinkContent(
            provider="google_docs", title="Đổi trả", text=text,
            documents=[Document(page_content=text, metadata={})],
        )

    async def no_delete(*_a, **_k):
        pytest.fail("an unchanged file must keep its indexed copy")

    monkeypatch.setattr("eccho_ai.modules.rag.services.read_link", read_link)
    monkeypatch.setattr(service.store, "delete_documents", no_delete)
    monkeypatch.setattr(service, "_embed_documents", lambda _t: pytest.fail("nothing to embed"))

    result = await service.ingest_url(
        url="https://docs.google.com/document/d/1fT9cLumi/edit",
        knowledge_item_id="item-1",
        previous_hash=hashlib.sha256(text.encode("utf-8")).hexdigest(),
    )

    assert result.unchanged is True
    assert result.document_id is None
    assert result.link["provider"] == "google_docs"


async def test_a_failed_update_keeps_the_old_copy(monkeypatch, service):
    from langchain_core.documents import Document

    from eccho_ai.modules.rag.links import LinkContent

    async def read_link(url, *, chunk_size):
        return LinkContent(
            provider="google_sheets", title="Bảng giá", text="Tên: Áo thun",
            documents=[Document(page_content="Tên: Áo thun", metadata={})],
        )

    async def embedding_down(_texts):
        raise RuntimeError("embedding provider down")

    monkeypatch.setattr("eccho_ai.modules.rag.services.read_link", read_link)
    monkeypatch.setattr(service, "_embed_documents", embedding_down)

    with pytest.raises(RuntimeError):
        await service.ingest_url(
            url="https://docs.google.com/spreadsheets/d/1Kq8vR2mXo7d/edit",
            knowledge_item_id="item-1",
            previous_hash="old",
        )

    # Only the half-made new copy goes, never the old one.
    assert "old-doc" not in service.store.deleted
    assert len(service.store.deleted) == 1


async def test_an_update_drops_only_the_copies_it_saw_before(monkeypatch, service):
    from langchain_core.documents import Document

    from eccho_ai.modules.rag.links import LinkContent

    async def read_link(url, *, chunk_size):
        return LinkContent(
            provider="google_sheets", title="Bảng giá", text="Tên: Áo thun",
            documents=[Document(page_content="Tên: Áo thun", metadata={})],
        )

    monkeypatch.setattr("eccho_ai.modules.rag.services.read_link", read_link)

    result = await service.ingest_url(
        url="https://docs.google.com/spreadsheets/d/1Kq8vR2mXo7d/edit",
        knowledge_item_id="item-1",
        previous_hash="old",
    )

    assert service.store.deleted == ["old-doc"]
    assert result.document_id not in service.store.deleted
