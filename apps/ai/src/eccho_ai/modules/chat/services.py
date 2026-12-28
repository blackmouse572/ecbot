"""Per-request chat orchestration helpers (agent input, context, config, RAG).

Agent construction lives in `eccho_ai.llm.agents`; `get_agent` / `AgentContext`
are re-exported here for callers/tests that import them from this module.
"""
from __future__ import annotations

from typing import TYPE_CHECKING, Any
from uuid import UUID

import sentry_sdk
from fastapi import Request
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.runnables.config import RunnableConfig

from eccho_ai.core.app_logger import get_logger
from eccho_ai.core.variables import AppVars
from eccho_ai.llm.agents.agent import AgentContext, get_agent  # re-exported
from eccho_ai.llm.prompts.reply_language import reply_language_note
from eccho_ai.llm.retrievers.retrieval import (
    RETRIEVAL_DISABLED,
    RETRIEVAL_ERROR,
    RETRIEVAL_FULL,
    RETRIEVAL_NO_DOCUMENTS,
    RAGRetrievalResult,
    RAGRetrievalService,
    RetrievalStageError,
    RetrievedMedia,
)
from eccho_ai.llm.tools.knowledge_tool import build_search_knowledge_tool
from eccho_ai.llm.tools.resolve import resolve_chatbot_tools
from eccho_ai.models.chat import Chatbots
from eccho_ai.modules.chat.constants import (
    DEFAULT_MAX_TOOL_ITERATIONS,
    FULL_KNOWLEDGE_MESSAGE_TEMPLATE,
    FULL_KNOWLEDGE_TEMPLATE,
    MEDIA_LIBRARY_DESCRIPTION_CHARS,
    MEDIA_LIBRARY_TEMPLATE,
    NO_ANSWER_FALLBACK,
    NO_KNOWLEDGE_MESSAGE_TEMPLATE,
    RAG_MESSAGE_TEMPLATE,
    SEARCH_FIRST_FALLBACK,
    SUPERSTEPS_PER_ROUND_HEADROOM,
)
from eccho_ai.modules.chat.customer_context import build_customer_context_block
from eccho_ai.modules.chat.models.agent_models import AgentRequestContext
from eccho_ai.modules.chat.models.chat_models import ChatRequest
from eccho_ai.modules.chat.summary import render_summary_block

if TYPE_CHECKING:
    from langgraph.graph.state import Command

__all__ = [
    "AgentContext",
    "get_agent",
    "get_agent_config",
    "get_agent_context",
    "get_agent_input",
    "get_rag_retrieval",
    "recursion_limit_for",
]

logger = get_logger(__name__)

rag_retrieval_service = RAGRetrievalService()


# ---- RAG helpers -----------------------------------------------------------


async def get_rag_retrieval(chat_request: ChatRequest) -> RAGRetrievalResult | None:
    if chat_request.action:
        return None

    try:
        return await rag_retrieval_service.retrieve(
            chatbot_id=chat_request.chatbot_id,
            query=chat_request.message or "",
        )
    except Exception as exc:
        logger.error(
            "rag_retrieval_failed",
            error=str(exc.__cause__ or exc),
            stage=getattr(exc, "code", None),
            chatbot_id=chat_request.chatbot_id,
        )
        sentry_sdk.capture_exception(exc)
        # Reported on `message-metadata` (#205); the prompt still gets the
        # message as is, as when retrieval does not run.
        return RAGRetrievalResult(
            query=chat_request.message or "",
            chunks=[],
            context="",
            status=RETRIEVAL_ERROR,
            # A fixed code, never the exception text (internal hosts, SQL).
            reason=exc.code if isinstance(exc, RetrievalStageError) else "retrieval_failed",
        )


def _media_line(media: RetrievedMedia) -> str:
    mime = media.mime_type or ""
    kind = "image" if mime.startswith("image/") else "PDF" if mime == "application/pdf" else "file"
    about = " ".join(media.description.split())
    if len(about) > MEDIA_LIBRARY_DESCRIPTION_CHARS:
        about = about[:MEDIA_LIBRARY_DESCRIPTION_CHARS].rstrip() + "..."
    return f"- id={media.id} | {kind} | {media.title}" + (f" | {about}" if about else "")


def can_search_again(retrieval: RAGRetrievalResult | None) -> bool:
    """Whether the agent gets search_knowledge: the chatbot has knowledge the
    first search may have missed. A failed search counts (the documents are
    there); knowledge sent whole (RETRIEVAL_FULL) does not: nothing is left."""
    return retrieval is not None and retrieval.status not in (
        RETRIEVAL_NO_DOCUMENTS,
        RETRIEVAL_DISABLED,
        RETRIEVAL_FULL,
    )


def _build_rag_message(
    message: str, retrieval: RAGRetrievalResult | None, can_search: bool = False
) -> str:
    if retrieval is None or retrieval.status == RETRIEVAL_ERROR:
        return message
    fallback = SEARCH_FIRST_FALLBACK if can_search else NO_ANSWER_FALLBACK
    if retrieval.status == RETRIEVAL_FULL:
        # The knowledge itself leads the conversation (get_agent_input).
        built = FULL_KNOWLEDGE_MESSAGE_TEMPLATE.format(message=message, fallback=fallback)
    elif not retrieval.has_context:
        built = NO_KNOWLEDGE_MESSAGE_TEMPLATE.format(message=message, fallback=fallback)
    else:
        built = RAG_MESSAGE_TEMPLATE.format(
            context=retrieval.context, message=message, fallback=fallback
        )
    if not retrieval.media:
        return built
    library = MEDIA_LIBRARY_TEMPLATE.format(items="\n".join(map(_media_line, retrieval.media)))
    return f"{library}\n\n{built}"


# ---- Per-request helpers ---------------------------------------------------


async def get_agent_input(
    chat_request: ChatRequest,
    retrieval: RAGRetrievalResult | None = None,
    workspace_id: str | UUID | None = None,
) -> Command[str] | dict[str, list[Any]]:
    if chat_request.action:
        # Deferred: langgraph is only needed on resume requests, not at import time / process boot.
        from langgraph.graph.state import Command

        return Command(resume=chat_request.action)

    # Stable blocks first, volatile ones on the newest message: the summary
    # only changes once per window step and the history only grows between
    # steps (apps/api), so the provider's prompt cache keeps hitting. The
    # summary is customer-derived, so it rides as user content like the
    # history it replaces, never with system weight. The customer context
    # changes whenever a tag or field does, so it rides with the newest
    # message (like <current_time>, see llm/prompts/current_time.py).
    messages: list[Any] = []
    if retrieval is not None and retrieval.status == RETRIEVAL_FULL:
        # The most stable block of all: first, so the prompt cache keeps it.
        messages.append(HumanMessage(content=FULL_KNOWLEDGE_TEMPLATE.format(context=retrieval.context)))
    if chat_request.summary:
        messages.append(HumanMessage(content=render_summary_block(chat_request.summary)))

    for turn in chat_request.history or []:
        if turn.role == "user":
            messages.append(HumanMessage(content=turn.content))
        else:
            messages.append(AIMessage(content=turn.content))

    customer_message = chat_request.message or ""
    note = reply_language_note(customer_message)
    if note:
        customer_message = f"{note}\n\n{customer_message}"
    message = _build_rag_message(customer_message, retrieval, can_search=can_search_again(retrieval))
    block = await build_customer_context_block(
        chat_request.customer_id, workspace_id=workspace_id
    )
    if block:
        message = f"{block}\n\n{message}"
    messages.append(HumanMessage(content=message))
    return {"messages": messages}


def get_agent_context(
    chat_request: ChatRequest,
    request: Request,
    chatbot: Chatbots | None = None,
    retrieval: RAGRetrievalResult | None = None,
    sources: list[dict[str, Any]] | None = None,
) -> AgentRequestContext:
    """`retrieval` is the turn's first search; when the chatbot has knowledge the
    agent also gets search_knowledge, which appends what it finds to `sources`."""
    tools = resolve_chatbot_tools(chatbot) if chatbot is not None else []
    if can_search_again(retrieval):
        tools = [
            *tools,
            build_search_knowledge_tool(
                chat_request.chatbot_id,
                sources if sources is not None else [],
                rag_retrieval_service,
            ),
        ]
    return AgentRequestContext(
        chatbot=chatbot,
        tools=tools or None,
        request_id=request.state.request_id,
        chatbot_id=chat_request.chatbot_id,
        conversation_id=chat_request.conversation_id,
        user_id=chat_request.user_id,
        provider_id=chat_request.provider_id,
        customer_id=chat_request.customer_id,
        contact_point_id=chat_request.contact_point_id,
        trigger_message_id=chat_request.trigger_message_id,
        steer_after_message_id=chat_request.steer_after_message_id,
        agent_timezone=chat_request.agent_timezone,
        customer_timezone=chat_request.customer_timezone,
        channel=chat_request.channel,
        provider_sort=chat_request.provider_sort or AppVars.OPENROUTER_PROVIDER_SORT or None,
        orders_enabled=chat_request.orders_enabled,
        max_tool_rounds=chat_request.max_tool_iterations or DEFAULT_MAX_TOOL_ITERATIONS,
    )


def recursion_limit_for(tool_rounds: int) -> int:
    """The safety-net LangGraph recursion_limit for a turn of `tool_rounds`
    (see get_agent_config). Shared with the eval harness, which builds its own
    run config."""
    return (tool_rounds + 1) * SUPERSTEPS_PER_ROUND_HEADROOM


def get_agent_config(chat_request: ChatRequest, request: Request) -> RunnableConfig:
    """Build the per-request LangGraph run config.

    The tool-round cap is ChatbotConfigMiddleware's job (it turns tools off for
    the call after the last round), so `recursion_limit` is only a safety net
    against a runaway graph. It is deliberately loose: each round costs one
    superstep per graph node (model, tools, and every middleware hook such as
    SteeringMiddleware's before_model), so a tight superstep formula silently
    shrinks the round budget whenever a middleware node is added.
    """
    iterations = chat_request.max_tool_iterations or DEFAULT_MAX_TOOL_ITERATIONS
    config: RunnableConfig = {"recursion_limit": recursion_limit_for(iterations)}
    if chat_request.conversation_id:
        config["run_id"] = request.state.request_id
        config["configurable"] = {"thread_id": chat_request.conversation_id}
    return config
