from __future__ import annotations

from pathlib import Path
from uuid import UUID, uuid4
from urllib.parse import urlparse
from typing import Any
import asyncio
import hashlib
import json
import os
import re

from fastapi import UploadFile
from langchain_core.documents import Document
from tenacity import retry

from eccho_ai.core.variables import AppVars
from eccho_ai.llm.retrievers.embeddings import aembed_documents_with_usage, get_embeddings_client
from eccho_ai.llm.retrievers.safe_fetch import (
    EgressBlockedError,
    HostUnresolvableError,
    assert_public_url,
)
from eccho_ai.llm.retrievers.retry import _RETRY, _retryable  # noqa: F401 (re-exported for tests)
from eccho_ai.modules.rag.constants import URL_NOT_PUBLIC
from eccho_ai.modules.rag.links import LinkContent, read_link
from eccho_ai.modules.rag.models import RAGDocumentResponse, RAGIngestResponse
from eccho_ai.llm.retrievers.text_processing import load_document, normalize_text
from eccho_ai.llm.retrievers.vector_store import PgVectorStore
from eccho_ai.llm.usage import TokenUsage


# What apps/api keeps of a website item's text, to show the owner.
URL_PREVIEW_CHARS = 2000
# Under apps/api's 300s ingest call, which also waits for the embedding.
URL_CRAWL_TIMEOUT_SECONDS = 240


class RAGIngestService:
    def __init__(self, store=None, embedder=None):
        self.embedding_dimension = AppVars.RAG_EMBEDDING_DIMENSION
        self.embedding_model = AppVars.RAG_EMBEDDING_MODEL
        self.store = store or PgVectorStore(embedding_dimension=self.embedding_dimension)
        self._embedder = embedder  # lazy: falls back to the shared client on first use

    async def ingest_upload(
        self,
        *,
        file: UploadFile,
        knowledge_item_id: str,
        chatbot_ids: list[str] | None = None,
        chunk_size: int | None = None,
        chunk_overlap: int | None = None,
        metadata: dict | None = None,
        title: str | None = None,
    ) -> RAGIngestResponse:
        chunk_size = chunk_size or AppVars.RAG_CHUNK_SIZE
        chunk_overlap = chunk_overlap if chunk_overlap is not None else AppVars.RAG_CHUNK_OVERLAP
        self._validate_chunking(chunk_size, chunk_overlap)

        document_id = uuid4()
        upload_path = await self._save_upload(file, document_id=document_id)

        document = await asyncio.to_thread(
            load_document,
            upload_path,
            source_filename=file.filename or upload_path.name,
            mime_type=file.content_type,
        )
        if not document.page_content:
            raise ValueError("No extractable text found in uploaded document")

        await self.store.delete_by_knowledge_item(knowledge_item_id)  # idempotent upsert

        merged_metadata = {
            **(metadata or {}),
            "knowledge_item_id": knowledge_item_id,
            "chatbot_ids": chatbot_ids or [],
            # Shown to operators as the source name (#204).
            **({"title": title} if title else {}),
        }
        chunk_count, usage = await self._ingest_document(
            document_id=document_id,
            document=document,
            source_filename=file.filename or upload_path.name,
            stored_path=str(upload_path),
            mime_type=file.content_type,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            metadata=merged_metadata,
        )

        return RAGIngestResponse(
            document_id=document_id,
            filename=file.filename or upload_path.name,
            stored_path=str(upload_path),
            mime_type=file.content_type,
            content_chars=len(document.page_content),
            chunk_count=chunk_count,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            embedding_model=self.embedding_model,
            embedding_dimension=self.embedding_dimension,
            usage=usage,
        )

    async def ingest_url(
        self,
        *,
        url: str,
        knowledge_item_id: str,
        chatbot_ids: list[str] | None = None,
        chunk_size: int | None = None,
        chunk_overlap: int | None = None,
        metadata: dict | None = None,
        only_main_content: bool = True,
        max_age: int | None = 172800000,
        parsers: list[str] | None = None,
        title: str | None = None,
        max_pages: int = 1,
        previous_hash: str | None = None,
    ) -> RAGIngestResponse:
        normalized_url = self._normalize_url(url)
        # Checked here, before the scraper: it failed on a private URL with a
        # bare "Invalid URL" that surfaced as a 502 and was retried (#165).
        try:
            await assert_public_url(normalized_url)
        except HostUnresolvableError:
            # Not a private address: let it fail as an unreadable page (502).
            raise
        except EgressBlockedError as exc:
            raise ValueError(URL_NOT_PUBLIC) from exc

        chunk_size = chunk_size or AppVars.RAG_CHUNK_SIZE
        chunk_overlap = chunk_overlap if chunk_overlap is not None else AppVars.RAG_CHUNK_OVERLAP
        self._validate_chunking(chunk_size, chunk_overlap)

        # A shared Google file is read from its export, like an uploaded
        # file: no scraper, and no pages to charge.
        link = await read_link(normalized_url, chunk_size=chunk_size)
        if link is not None:
            return await self._ingest_link(
                link,
                url=normalized_url,
                knowledge_item_id=knowledge_item_id,
                chatbot_ids=chatbot_ids,
                chunk_size=chunk_size,
                chunk_overlap=chunk_overlap,
                metadata=metadata,
                title=title,
                previous_hash=previous_hash,
            )

        api_key = AppVars.FIRECRAWL_API_KEY.get_secret_value()
        if not api_key:
            raise ValueError("FIRECRAWL_API_KEY is not configured")

        if max_pages > 1:
            firecrawl_documents = await asyncio.to_thread(
                self._crawl_site,
                api_key=api_key,
                url=normalized_url,
                limit=max_pages,
                only_main_content=only_main_content,
                max_age=max_age,
                parsers=parsers or ["pdf"],
            )
        else:
            firecrawl_documents = [
                await asyncio.to_thread(
                    self._scrape_url,
                    api_key=api_key,
                    url=normalized_url,
                    only_main_content=only_main_content,
                    max_age=max_age,
                    parsers=parsers or ["pdf"],
                )
            ]

        # One Document per page, so each chunk names the page it came from.
        pages: list[Document] = []
        for firecrawl_document in firecrawl_documents:
            page_text = normalize_text(self._extract_firecrawl_text(firecrawl_document))
            if not page_text:
                continue
            page_metadata = self._firecrawl_metadata(firecrawl_document)
            page_url = page_metadata.get("source_url") or page_metadata.get("url") or normalized_url
            # The seed was checked above; a crawled link gets the same check,
            # so a public page linking to a private address adds nothing.
            if page_url != normalized_url:
                try:
                    await assert_public_url(page_url)
                except EgressBlockedError:
                    continue
                except HostUnresolvableError:
                    pass  # the scraper reached it, so it is not private
            pages.append(
                Document(
                    page_content=page_text,
                    metadata={
                        "source": page_url,
                        "mime_type": "text/markdown",
                        "extension": ".md",
                        "source_type": "url",
                        "title": page_metadata.get("title"),
                    },
                )
            )
        if not pages:
            raise ValueError("No extractable text found in scraped URL")
        # The page the owner entered leads the preview and gives the title;
        # the crawl may return it anywhere, or not at all (no text on it).
        pages.sort(key=lambda page: page.metadata["source"].rstrip("/") != normalized_url.rstrip("/"))

        text = "\n\n".join(page.page_content for page in pages)
        document_id = uuid4()
        source_filename = self._url_source_filename(normalized_url)
        stored_path = self._save_text_document(
            text,
            document_id=document_id,
            filename=source_filename,
        )
        for page in pages:
            page.metadata["local_path"] = str(stored_path)
        page_title = pages[0].metadata.get("title")
        merged_metadata = {
            **(metadata or {}),
            "knowledge_item_id": knowledge_item_id,
            "chatbot_ids": chatbot_ids or [],
            "source_type": "url",
            "source_url": normalized_url,
            "pages": [page.metadata["source"] for page in pages],
            "title": title or page_title,
        }

        await self.store.delete_by_knowledge_item(knowledge_item_id)  # idempotent upsert
        chunk_count, usage = await self._ingest_document(
            document_id=document_id,
            document=pages,
            source_filename=source_filename,
            stored_path=str(stored_path),
            mime_type="text/markdown",
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            metadata=merged_metadata,
        )

        return RAGIngestResponse(
            document_id=document_id,
            filename=source_filename,
            stored_path=str(stored_path),
            mime_type="text/markdown",
            content_chars=len(text),
            chunk_count=chunk_count,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            embedding_model=self.embedding_model,
            embedding_dimension=self.embedding_dimension,
            usage=usage,
            pages_crawled=len(pages),
            page_title=page_title,
            preview=text[:URL_PREVIEW_CHARS],
        )

    async def _ingest_link(
        self,
        link: LinkContent,
        *,
        url: str,
        knowledge_item_id: str,
        chatbot_ids: list[str] | None,
        chunk_size: int,
        chunk_overlap: int,
        metadata: dict | None,
        title: str | None,
        previous_hash: str | None = None,
    ) -> RAGIngestResponse:
        if not link.text:
            raise ValueError("No extractable text found in scraped URL")
        content_hash = hashlib.sha256(link.text.encode("utf-8")).hexdigest()
        if previous_hash and previous_hash == content_hash:
            # Same file as last time: keep the indexed copy, embed nothing.
            return RAGIngestResponse(
                filename="",
                stored_path="",
                chunk_size=chunk_size,
                chunk_overlap=chunk_overlap,
                embedding_model=self.embedding_model,
                embedding_dimension=self.embedding_dimension,
                page_title=link.title,
                link=link.summary(),
                content_hash=content_hash,
                unchanged=True,
            )
        document_id = uuid4()
        source_filename = f"{self._safe_filename(link.title or self._url_source_filename(url))}.txt"
        stored_path = self._save_text_document(link.text, document_id=document_id, filename=source_filename)
        for document in link.documents:
            document.metadata["local_path"] = str(stored_path)
        merged_metadata = {
            **(metadata or {}),
            "knowledge_item_id": knowledge_item_id,
            "chatbot_ids": chatbot_ids or [],
            "source_type": "url",
            "source_url": url,
            "provider": link.provider,
            "title": title or link.title,
        }
        # Index the new copy first and drop the old one after, so a failed
        # update leaves the agent the last good copy. Only the copies seen
        # before indexing are dropped: an update running at the same time
        # never deletes the other's new copy.
        previous_ids = await self.store.document_ids_for_item(knowledge_item_id)
        try:
            chunk_count, usage = await self._ingest_document(
                document_id=document_id,
                document=link.documents,
                source_filename=source_filename,
                stored_path=str(stored_path),
                mime_type="text/plain",
                chunk_size=chunk_size,
                chunk_overlap=chunk_overlap,
                metadata=merged_metadata,
            )
        except Exception:
            # A half-made copy must not count toward the workspace's storage.
            await self.store.delete_documents([document_id])
            raise
        await self.store.delete_documents(previous_ids)
        return RAGIngestResponse(
            document_id=document_id,
            filename=source_filename,
            stored_path=str(stored_path),
            mime_type="text/plain",
            content_chars=len(link.text),
            chunk_count=chunk_count,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            embedding_model=self.embedding_model,
            embedding_dimension=self.embedding_dimension,
            usage=usage,
            page_title=link.title,
            preview=link.text[:URL_PREVIEW_CHARS],
            link=link.summary(),
            content_hash=content_hash,
        )

    async def ingest_text(
        self,
        *,
        knowledge_item_id: str,
        text: str,
        title: str,
        chatbot_ids: list[str] | None = None,
        knowledge_base_id: str | None = None,
        chunk_size: int | None = None,
        chunk_overlap: int | None = None,
        faq: bool = False,
    ) -> RAGIngestResponse:
        chunk_size = chunk_size or AppVars.RAG_CHUNK_SIZE
        chunk_overlap = chunk_overlap if chunk_overlap is not None else AppVars.RAG_CHUNK_OVERLAP
        self._validate_chunking(chunk_size, chunk_overlap)

        clean = normalize_text(text)
        if not clean:
            raise ValueError("No extractable text found in text item")

        document_id = uuid4()
        source_filename = f"{self._safe_filename(title)}.txt"
        stored_path = self._save_text_document(clean, document_id=document_id, filename=source_filename)

        await self.store.delete_by_knowledge_item(knowledge_item_id)
        doc_metadata = {"source": title, "local_path": str(stored_path),
                        "mime_type": "text/plain", "extension": ".txt", "source_type": "text"}
        # The splitter packs short paragraphs into one chunk; an FAQ keeps
        # each question and answer apart, one document per paragraph.
        parts = [p for p in clean.split("\n\n") if p.strip()] if faq else [clean]
        document = [Document(page_content=part, metadata=doc_metadata) for part in parts]
        merged_metadata = {
            "knowledge_item_id": knowledge_item_id,
            "chatbot_ids": chatbot_ids or [],
            "knowledge_base_id": knowledge_base_id,
            "source_type": "text",
            "title": title,
        }
        chunk_count, usage = await self._ingest_document(
            document_id=document_id, document=document, source_filename=source_filename,
            stored_path=str(stored_path), mime_type="text/plain",
            chunk_size=chunk_size, chunk_overlap=chunk_overlap, metadata=merged_metadata,
        )
        return RAGIngestResponse(
            document_id=document_id, filename=source_filename, stored_path=str(stored_path),
            mime_type="text/plain", content_chars=len(clean), chunk_count=chunk_count,
            chunk_size=chunk_size, chunk_overlap=chunk_overlap,
            embedding_model=self.embedding_model, embedding_dimension=self.embedding_dimension,
            usage=usage,
        )

    async def list_documents(self, *, limit: int = 20) -> list[RAGDocumentResponse]:
        rows = await self.store.list_documents(limit=limit)
        return [RAGDocumentResponse.model_validate(row) for row in rows]

    @retry(**_RETRY)
    async def _embed_documents(self, texts: list[str]) -> tuple[list[list[float]], TokenUsage | None]:
        return await aembed_documents_with_usage(self._embedder or get_embeddings_client(), texts)

    async def _ingest_document(
        self,
        *,
        document_id: UUID,
        document: Document | list[Document],
        source_filename: str,
        stored_path: str,
        mime_type: str | None,
        chunk_size: int,
        chunk_overlap: int,
        metadata: dict[str, Any],
    ) -> tuple[int, TokenUsage | None]:
        documents = document if isinstance(document, list) else [document]
        content = "\n\n".join(doc.page_content for doc in documents)
        content_hash = hashlib.sha256(content.encode("utf-8")).hexdigest()
        await self.store.create_document(
            document_id=document_id,
            source_filename=source_filename,
            local_path=stored_path,
            mime_type=mime_type,
            content_hash=content_hash,
            content_chars=len(content),
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            embedding_model=self.embedding_model,
            metadata=metadata,
        )

        try:
            from langchain_text_splitters import RecursiveCharacterTextSplitter

            splitter = RecursiveCharacterTextSplitter(
                chunk_size=chunk_size,
                chunk_overlap=chunk_overlap,
                separators=["\n\n", "\n", ". ", " ", ""],
            )
            chunks = splitter.split_documents(documents)
            chunk_texts = [chunk.page_content for chunk in chunks if chunk.page_content.strip()]
            chunk_metadatas = [
                {**chunk.metadata, "chunk_index": index}
                for index, chunk in enumerate(chunks)
                if chunk.page_content.strip()
            ]
            if not chunk_texts:
                raise ValueError("No chunks generated from document")

            embeddings, usage = await self._embed_documents(chunk_texts)
            self._validate_embeddings(embeddings, expected_count=len(chunk_texts))
            await self.store.replace_chunks(
                document_id=document_id,
                chunks=chunk_texts,
                embeddings=embeddings,
                metadatas=chunk_metadatas,
            )
        except Exception as exc:
            await self.store.mark_failed(document_id=document_id, error_message=str(exc))
            raise

        return len(chunk_texts), usage

    async def _save_upload(self, file: UploadFile, *, document_id: UUID) -> Path:
        upload_dir = Path(AppVars.RAG_LOCAL_STORAGE_DIR)
        if not upload_dir.is_absolute():
            upload_dir = Path(os.getcwd()) / upload_dir
        upload_dir.mkdir(parents=True, exist_ok=True)

        filename = self._safe_filename(file.filename or "document")
        path = upload_dir / f"{document_id}-{filename}"
        data = await file.read()
        path.write_bytes(data)
        return path

    def _save_text_document(self, text: str, *, document_id: UUID, filename: str) -> Path:
        upload_dir = Path(AppVars.RAG_LOCAL_STORAGE_DIR)
        if not upload_dir.is_absolute():
            upload_dir = Path(os.getcwd()) / upload_dir
        upload_dir.mkdir(parents=True, exist_ok=True)

        path = upload_dir / f"{document_id}-{self._safe_filename(filename)}"
        path.write_text(text, encoding="utf-8")
        return path

    @staticmethod
    @retry(**_RETRY)
    def _scrape_url(
        *,
        api_key: str,
        url: str,
        only_main_content: bool,
        max_age: int | None,
        parsers: list[str],
    ):
        from firecrawl import Firecrawl

        app = Firecrawl(api_key=api_key)
        return app.scrape(
            url,
            only_main_content=only_main_content,
            max_age=max_age,
            parsers=parsers,
            formats=["markdown"],
        )

    # No retry here: a crawl takes minutes, and apps/api's Cloud Tasks
    # delivery already retries the whole ingest.
    @staticmethod
    def _crawl_site(
        *,
        api_key: str,
        url: str,
        limit: int,
        only_main_content: bool,
        max_age: int | None,
        parsers: list[str],
    ) -> list[Any]:
        from firecrawl import Firecrawl

        app = Firecrawl(api_key=api_key)
        job = app.crawl(
            url,
            limit=limit,
            only_main_content=only_main_content,
            max_age=max_age,
            parsers=parsers,
            formats=["markdown"],
            timeout=URL_CRAWL_TIMEOUT_SECONDS,
        )
        if job.status == "failed":
            raise RuntimeError(f"Firecrawl crawl failed for {url}")
        return list(job.data)

    @staticmethod
    def _extract_firecrawl_text(document: Any) -> str:
        if hasattr(document, "model_dump"):
            data = document.model_dump(mode="json", exclude_none=True)
        elif isinstance(document, dict):
            data = document
        else:
            data = {}

        for field in ("markdown", "summary", "html", "raw_html"):
            value = data.get(field) if data else getattr(document, field, None)
            if isinstance(value, str) and value.strip():
                return value

        json_value = data.get("json") if data else None
        if json_value:
            return json.dumps(json_value, ensure_ascii=False)
        return ""

    @staticmethod
    def _firecrawl_metadata(document: Any) -> dict[str, Any]:
        metadata = getattr(document, "metadata", None)
        if metadata is None:
            return {}
        if hasattr(metadata, "model_dump"):
            return metadata.model_dump(mode="json", exclude_none=True)
        if isinstance(metadata, dict):
            return metadata
        return dict(metadata)

    @staticmethod
    def _normalize_url(url: str) -> str:
        clean_url = (url or "").strip()
        if not clean_url:
            raise ValueError("url is required")
        if not re.match(r"^https?://", clean_url, flags=re.IGNORECASE):
            clean_url = f"https://{clean_url}"

        parsed = urlparse(clean_url)
        if not parsed.netloc:
            raise ValueError("url must include a valid host")
        return clean_url

    @classmethod
    def _url_source_filename(cls, url: str) -> str:
        parsed = urlparse(url)
        slug_source = f"{parsed.netloc}{parsed.path}".strip("/")
        slug = cls._safe_filename(slug_source.replace("/", "-"))
        return f"{slug or 'webpage'}.md"

    @staticmethod
    def _safe_filename(filename: str) -> str:
        name = Path(filename).name.strip() or "document"
        name = re.sub(r"[^A-Za-z0-9._-]+", "-", name)
        return name.strip(".-") or "document"

    @staticmethod
    def _validate_chunking(chunk_size: int, chunk_overlap: int) -> None:
        if chunk_size < 100:
            raise ValueError("chunk_size must be at least 100")
        if chunk_overlap < 0:
            raise ValueError("chunk_overlap must be greater than or equal to 0")
        if chunk_overlap >= chunk_size:
            raise ValueError("chunk_overlap must be smaller than chunk_size")

    def _validate_embeddings(self, embeddings: list[list[float]], *, expected_count: int) -> None:
        if len(embeddings) != expected_count:
            raise ValueError(f"Embedding count mismatch: expected {expected_count}, got {len(embeddings)}")

        for index, embedding in enumerate(embeddings):
            if len(embedding) != self.embedding_dimension:
                raise ValueError(
                    f"Embedding dimension mismatch at chunk {index}: "
                    f"expected {self.embedding_dimension}, got {len(embedding)}"
                )
