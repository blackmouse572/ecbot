from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from eccho_ai.core.app_logger import get_logger
from eccho_ai.core.security import require_internal_token
from eccho_ai.models.app_models import AppResponse
from eccho_ai.models.chat import Chatbots
from eccho_ai.modules.rag.constants import URL_FETCH_FAILED
from eccho_ai.modules.rag.links import (
    CHECK_TIMEOUT_SECONDS,
    LinkNotSharedError,
    LinkTooManyRowsError,
    detect_link,
    read_link,
)
from eccho_ai.modules.rag.models import RAGChatbotLinksRequest, RAGLinkCheckRequest, RAGRetrieveRequest, RAGTextIngestRequest, RAGUrlIngestRequest
from eccho_ai.llm.retrievers.retrieval import RAGRetrievalService
from eccho_ai.modules.rag.services import RAGIngestService
from eccho_ai.modules.rag.media import MediaIngestService
from eccho_ai.core.postgres import PostgresRepo


logger = get_logger(__name__)

router = APIRouter(
    prefix="/rag", tags=["RAG"], dependencies=[Depends(require_internal_token)]
)
rag_ingest_service = RAGIngestService()
rag_retrieval_service = RAGRetrievalService()
media_ingest_service = MediaIngestService(
    store=rag_ingest_service.store, ingest_text=rag_ingest_service.ingest_text
)


@router.post("/ingest/upload")
async def upload_document(
    file: UploadFile = File(...),
    knowledge_item_id: str = Form(...),
    chatbot_ids: str = Form(default=""),
    chunk_size: int | None = Form(default=None),
    chunk_overlap: int | None = Form(default=None),
    knowledge_base_id: str | None = Form(default=None),
    title: str | None = Form(default=None),
):
    parsed_chatbot_ids = [s.strip() for s in (chatbot_ids or "").split(",") if s.strip()]
    try:
        result = await rag_ingest_service.ingest_upload(
            file=file,
            knowledge_item_id=knowledge_item_id,
            chatbot_ids=parsed_chatbot_ids,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            metadata={"knowledge_base_id": knowledge_base_id} if knowledge_base_id else {},
            title=title,
        )
        return AppResponse(data=result)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/ingest/url")
async def ingest_url(request: RAGUrlIngestRequest):
    try:
        result = await rag_ingest_service.ingest_url(
            url=request.url,
            knowledge_item_id=request.knowledge_item_id,
            chatbot_ids=request.chatbot_ids,
            chunk_size=request.chunk_size,
            chunk_overlap=request.chunk_overlap,
            only_main_content=request.only_main_content,
            max_age=request.max_age,
            parsers=request.parsers,
            title=request.title,
            max_pages=request.max_pages,
            previous_hash=request.previous_hash,
            metadata={"knowledge_base_id": request.knowledge_base_id} if request.knowledge_base_id else {},
        )
        return AppResponse(data=result)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        # The raw scraper error ("Invalid URL", timeouts) means nothing to the
        # owner who reads it on the item; keep it in the log instead.
        logger.warning("url_ingest_failed", url=request.url, error=str(exc))
        raise HTTPException(status_code=502, detail=URL_FETCH_FAILED) from exc


@router.post("/links/check")
async def check_link(request: RAGLinkCheckRequest):
    """What a pasted shared link holds, before the item is saved.

    None: no reader knows the link (a website). A known link that can't be
    read says why in `error`; one that can't be reached at all is a 502.
    """
    url = request.url.strip()
    found = detect_link(url)
    if not found:
        return AppResponse(data=None)
    provider = found[0]
    try:
        content = await read_link(url, timeout=CHECK_TIMEOUT_SECONDS)
    except LinkNotSharedError:
        return AppResponse(data={"provider": provider, "error": "not_shared"})
    except LinkTooManyRowsError as exc:
        return AppResponse(data={"provider": provider, "error": "too_many_rows", "rows": exc.rows})
    except Exception as exc:
        logger.warning("link_check_failed", url=url, error=str(exc))
        raise HTTPException(status_code=502, detail=URL_FETCH_FAILED) from exc
    return AppResponse(data={**content.summary(), "error": None})


@router.post("/ingest/text")
async def ingest_text(request: RAGTextIngestRequest):
    try:
        result = await rag_ingest_service.ingest_text(
            knowledge_item_id=request.knowledge_item_id, text=request.text,
            title=request.title, chatbot_ids=request.chatbot_ids,
            knowledge_base_id=request.knowledge_base_id,
            chunk_size=request.chunk_size, chunk_overlap=request.chunk_overlap,
            faq=request.faq,
        )
        return AppResponse(data=result)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/ingest/media")
async def ingest_media(
    file: UploadFile = File(...),
    knowledge_item_id: str = Form(...),
    title: str = Form(...),
    url: str = Form(...),
    chatbot_ids: str = Form(default=""),
    description: str | None = Form(default=None),
    # False: the agent reads the item but never sends it.
    sendable: bool = Form(default=True),
):
    try:
        result = await media_ingest_service.ingest(
            content=await file.read(),
            mime_type=file.content_type or "",
            knowledge_item_id=knowledge_item_id,
            chatbot_ids=[s.strip() for s in chatbot_ids.split(",") if s.strip()],
            title=title,
            url=url,
            description=description,
            sendable=sendable,
        )
        return AppResponse(data=result)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/documents")
async def list_documents(limit: int = 20):
    documents = await rag_ingest_service.list_documents(limit=limit)
    return AppResponse(data=documents)


@router.get("/chatbots")
async def list_chatbots(limit: int = 50):
    chatbot_db = PostgresRepo[Chatbots].get_instance()
    chatbots = await chatbot_db.get_all(Chatbots, limit=limit)
    return AppResponse(data=[
        {
            "id": str(chatbot.id),
            "name": chatbot.name,
            "status": chatbot.status,
            "model_provider": chatbot.model_provider,
            "model_text_name": chatbot.model_text_name,
        }
        for chatbot in chatbots
    ])


@router.patch("/documents/by-item/{knowledge_item_id}/chatbots")
async def update_document_chatbots(knowledge_item_id: str, request: RAGChatbotLinksRequest):
    store = rag_ingest_service.store
    updated = await store.update_chatbot_links(knowledge_item_id, request.chatbot_ids)
    updated += await store.update_media_chatbot_links(knowledge_item_id, request.chatbot_ids)
    return AppResponse(data={"updated": updated})


@router.delete("/documents/by-item/{knowledge_item_id}")
async def delete_document_by_item(knowledge_item_id: str):
    store = rag_ingest_service.store
    removed = await store.delete_by_knowledge_item(knowledge_item_id)
    removed += await store.delete_media_by_knowledge_item(knowledge_item_id)
    return AppResponse(data={"removed": removed})


@router.post("/retrieve")
async def retrieve_context(request: RAGRetrieveRequest):
    result = await rag_retrieval_service.retrieve(
        chatbot_id=request.chatbot_id,
        query=request.query,
    )
    return AppResponse(data={
        "query": result.query,
        "context": result.context,
        "sources": result.source_attributions,
        "chunks": [
            {
                "chunk_id": chunk.chunk_id,
                "document_id": chunk.document_id,
                "filename": chunk.filename,
                "chunk_index": chunk.chunk_index,
                "content": chunk.content,
                "similarity_score": chunk.similarity_score,
                "fts_score": chunk.fts_score,
                "rerank_score": chunk.rerank_score,
                "sources": sorted(chunk.sources),
                "metadata": chunk.metadata,
            }
            for chunk in result.chunks
        ],
    })
