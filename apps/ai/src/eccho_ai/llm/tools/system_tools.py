"""Customer-aware system tools for the agent.

These tools are hardcoded into every agent (NOT operator-configurable, NOT in
the Phase 10 Tool Registry).

- Reads (`get_customer_field`, `list_customer_fields`) hit Postgres directly.
- Writes hit apps/api over HTTP so permissions live in one place. apps/api
  enforces the workspace boundary and emits domain events that #169 will
  consume for match detection.
"""

import asyncio
import logging
import time
import unicodedata
from typing import Annotated, Any
from uuid import UUID

from pydantic import BaseModel, Field

from langchain.tools import ToolRuntime
from langchain_core.messages import HumanMessage, ToolMessage
from langchain_core.tools import tool
from sqlalchemy import select
from sqlmodel import col

from eccho_ai.models.customer_tags import CustomerTags
from eccho_ai.models.customers import Customers
from eccho_ai.modules.chat.customer_context import MAX_CATALOG_TAGS
from eccho_ai.modules.chat.models.agent_models import AgentRequestContext
from eccho_ai.core.api_client import ApiClient, ApiClientError
from eccho_ai.core.postgres import PostgresRepo
from eccho_ai.llm.tools.constants import (
    END_WITHOUT_REPLY,
    FOLLOWUP_FAILED,
    FOLLOWUP_TIME_REJECTED,
    FOLLOWUP_UNAVAILABLE,
    HANDOFF_FAILED,
    HANDOFF_UNAVAILABLE,
    ORDER_NOT_SAVED,
    ORDER_REJECTED,
    TAG_NOT_FOUND,
)
from eccho_ai.core.variables import AppVars
from eccho_ai.llm.retrievers.vector_store import PgVectorStore
from eccho_ai.modules.rag.constants import MEDIA_DOC_TYPES
from eccho_ai.llm.tools.image_urls import (
    from_operator_tool,
    in_tool_results,
    successful_result,
    is_known_image_url,
)

logger = logging.getLogger("uvicorn.info")


def _get_customer_id() -> str | None:
    from langgraph.runtime import get_runtime

    try:
        runtime = get_runtime(AgentRequestContext)
        ctx = runtime.context
    except Exception:  # pragma: no cover — runtime missing outside agent
        return None
    if ctx is None:
        return None
    return getattr(ctx, "customer_id", None)


_ENSURE_LOCKS: dict[str, asyncio.Lock] = {}


async def _ensure_customer_id() -> str | None:
    """The customer to write to, created now for an anonymous visitor.

    Website widget and API channel visitors have no Customer until they share
    something, so a tool that saves what they shared asks apps/api to create
    one for this conversation first. None at the plan's customer limit or
    outside a real conversation (test chat).
    """
    customer_id = _get_customer_id()
    if customer_id:
        return customer_id
    conversation_id = _as_uuid(_get_session_id())
    if not conversation_id:
        return None
    # Parallel tool calls in one turn share the customer they create.
    lock = _ENSURE_LOCKS.setdefault(conversation_id, asyncio.Lock())
    try:
        async with lock:
            customer_id = _get_customer_id()
            if customer_id:
                return customer_id
            try:
                result = await ApiClient.get_instance().post(
                    f"/system/conversations/{conversation_id}/customer", {}
                )
            except ApiClientError as exc:
                logger.warning("ensure customer failed for %s: %s", conversation_id, exc)
                return None
            customer_id = result.get("customerId") if isinstance(result, dict) else None
            if customer_id:
                _remember_customer_id(customer_id)
            return customer_id
    finally:
        # A waiter still holds this lock; a later caller finds the customer
        # already in context, so dropping the entry is safe.
        if not lock.locked():
            _ENSURE_LOCKS.pop(conversation_id, None)


def _remember_customer_id(customer_id: str) -> None:
    """Later tool calls in this turn write to the same new customer."""
    from langgraph.runtime import get_runtime

    try:
        ctx = get_runtime(AgentRequestContext).context
    except Exception:  # pragma: no cover — runtime missing outside agent
        return
    if ctx is not None:
        ctx.customer_id = customer_id


def _get_chatbot() -> Any:
    from langgraph.runtime import get_runtime

    try:
        ctx = get_runtime(AgentRequestContext).context
    except Exception:  # pragma: no cover — runtime missing outside agent
        return None
    return getattr(ctx, "chatbot", None)


def _get_session_id() -> str | None:
    """Pull the active conversation id from LangGraph's thread_id config.

    The chat router seeds `thread_id` from `ChatRequest.chat_session_id`, which
    apps/api wires to `conversation.id`. That's exactly the conversation we
    want to escalate on `triggers_handoff` tags.
    """
    try:
        from langchain_core.runnables.config import ensure_config

        cfg = ensure_config()
        return cfg.get("configurable", {}).get("thread_id")
    except Exception:
        return None


def _get_followup_context() -> dict[str, Any] | None:
    """Full agent context needed to schedule/cancel a followup."""
    from langgraph.runtime import get_runtime

    try:
        runtime = get_runtime(AgentRequestContext)
        ctx = runtime.context
    except Exception:  # pragma: no cover — runtime missing outside agent
        return None
    if ctx is None:
        return None
    return {
        "conversation_id": getattr(ctx, "conversation_id", None),
        "chatbot_id": getattr(ctx, "chatbot_id", None),
        "user_id": getattr(ctx, "user_id", None),
        "provider_id": getattr(ctx, "provider_id", None),
        "customer_id": getattr(ctx, "customer_id", None),
        "contact_point_id": getattr(ctx, "contact_point_id", None),
        "trigger_message_id": getattr(ctx, "trigger_message_id", None),
    }


def _truncate(value: Any, n: int = 80) -> str:
    s = str(value)
    return s if len(s) <= n else s[: n - 1] + "…"


def _log_call(name: str, args_summary: str, status: str, duration_ms: float) -> None:
    logger.info(
        "system_tool name=%s args=%s status=%s duration_ms=%.1f",
        name,
        args_summary,
        status,
        duration_ms,
    )


async def _read_customer_metadata(customer_id: str) -> dict[str, Any] | None:
    repo = PostgresRepo.get_instance()
    async with repo.session_factory() as session:
        # col() wraps the model attributes so the type checker treats them as
        # column expressions (SQLModel types them as their field values).
        stmt = select(
            col(Customers.metadata_), col(Customers.merged_into_customer_id)
        ).where(
            col(Customers.id) == UUID(customer_id)  # asyncpg needs a UUID, not a str
        )
        row = (await session.exec(stmt)).first()  # type: ignore[attr-defined]
    if row is None:
        return None
    metadata, merged_into = row
    if merged_into is not None:
        return None
    return metadata or {}


# ─── Read tools ──────────────────────────────────────────────────────────────


@tool
async def get_customer_field(key: str) -> str | None:
    """Return the value stored under `key` in the customer's metadata, or null."""
    started = time.perf_counter()
    customer_id = _get_customer_id()
    if not customer_id:
        _log_call("get_customer_field", _truncate(key), "no_context", 0)
        return None
    try:
        metadata = await _read_customer_metadata(customer_id)
        if metadata is None:
            _log_call(
                "get_customer_field",
                _truncate(key),
                "missing",
                (time.perf_counter() - started) * 1000,
            )
            return None
        value = metadata.get(key)
        _log_call(
            "get_customer_field",
            _truncate(key),
            "ok",
            (time.perf_counter() - started) * 1000,
        )
        return None if value is None else str(value)
    except Exception as exc:
        _log_call(
            "get_customer_field",
            _truncate(key),
            f"error:{type(exc).__name__}",
            (time.perf_counter() - started) * 1000,
        )
        return None


@tool
async def list_customer_fields() -> list[str]:
    """List all metadata keys currently stored on the customer."""
    started = time.perf_counter()
    customer_id = _get_customer_id()
    if not customer_id:
        _log_call("list_customer_fields", "-", "no_context", 0)
        return []
    try:
        metadata = await _read_customer_metadata(customer_id)
        if metadata is None:
            _log_call(
                "list_customer_fields",
                "-",
                "missing",
                (time.perf_counter() - started) * 1000,
            )
            return []
        keys = sorted(metadata.keys())
        _log_call(
            "list_customer_fields",
            f"count={len(keys)}",
            "ok",
            (time.perf_counter() - started) * 1000,
        )
        return keys
    except Exception as exc:
        _log_call(
            "list_customer_fields",
            "-",
            f"error:{type(exc).__name__}",
            (time.perf_counter() - started) * 1000,
        )
        return []


# ─── Write tools (route through apps/api) ────────────────────────────────────


@tool
async def set_customer_field(key: str, value: str) -> dict[str, Any]:
    """Save the customer's delivery address (key `address`), or a detail your
    instructions ask you to collect, under `key`. Call it in the same turn
    they share it. Use update_customer_profile for name, phone, email and
    language."""
    started = time.perf_counter()
    customer_id = await _ensure_customer_id()
    if not customer_id:
        _log_call("set_customer_field", _truncate(key), "no_context", 0)
        return {"error": "no customer context"}
    try:
        result = await ApiClient.get_instance().post(
            f"/system/customers/{customer_id}/fields",
            {"key": key, "value": value},
        )
        _log_call(
            "set_customer_field",
            _truncate(key),
            "ok",
            (time.perf_counter() - started) * 1000,
        )
        return result if isinstance(result, dict) else {"data": result}
    except ApiClientError as exc:
        _log_call(
            "set_customer_field",
            _truncate(key),
            "error",
            (time.perf_counter() - started) * 1000,
        )
        return {"error": str(exc)}


@tool
async def update_customer_profile(
    name: str | None = None,
    phone: str | None = None,
    email: str | None = None,
    language: str | None = None,
) -> dict[str, Any]:
    """Save the customer's name, phone, email or language as soon as they
    share any of them. Pass only the fields they gave."""
    started = time.perf_counter()
    customer_id = await _ensure_customer_id()
    if not customer_id:
        _log_call("update_customer_profile", "-", "no_context", 0)
        return {"error": "no customer context"}
    payload: dict[str, Any] = {}
    if name is not None:
        payload["name"] = name
    if phone is not None:
        payload["phone"] = phone
    if email is not None:
        payload["email"] = email
    if language is not None:
        payload["language"] = language
    if not payload:
        _log_call("update_customer_profile", "-", "noop", 0)
        return {"updated": False}
    try:
        result = await ApiClient.get_instance().post(
            f"/system/customers/{customer_id}/profile",
            payload,
        )
        _log_call(
            "update_customer_profile",
            _truncate(",".join(payload.keys())),
            "ok",
            (time.perf_counter() - started) * 1000,
        )
        return result if isinstance(result, dict) else {"data": result}
    except ApiClientError as exc:
        _log_call(
            "update_customer_profile",
            _truncate(",".join(payload.keys())),
            "error",
            (time.perf_counter() - started) * 1000,
        )
        return {"error": str(exc)}


def _is_test_chat() -> bool:
    """The dashboard test chat (and MCP test_chatbot): no conversation."""
    from langgraph.runtime import get_runtime

    try:
        ctx = get_runtime(AgentRequestContext).context
    except Exception:
        # Outside an agent run: "no customer context", never a simulated success.
        return False
    return ctx is not None and getattr(ctx, "conversation_id", None) is None


async def _workspace_tags() -> list[tuple[str, bool]] | None:
    """(name, triggers_handoff) of the chatbot's workspace tags, by name.
    None when they cannot be read."""
    chatbot = _get_chatbot()
    workspace_id = getattr(chatbot, "workspace_id", None)
    if workspace_id is None:
        return None
    repo = PostgresRepo.get_instance()
    try:
        async with repo.session_factory() as session:
            stmt = (
                select(col(CustomerTags.name), col(CustomerTags.triggers_handoff))
                .where(
                    col(CustomerTags.workspace_id) == workspace_id,
                    col(CustomerTags.deleted_at).is_(None),
                )
                .order_by(col(CustomerTags.name))
            )
            rows = (await session.exec(stmt)).all()  # type: ignore[attr-defined]
    except Exception as exc:  # noqa: BLE001
        logger.warning("workspace tags unavailable: %s", exc)
        return None
    return [(name, bool(handoff)) for name, handoff in rows]


def _without_emoji(name: str) -> str:
    # Mirrors apps/api findOneByWorkspaceAndName: some models send the
    # catalog's emoji with the name ("Angry 🚨").
    return "".join(
        ch for ch in name
        if unicodedata.category(ch) != "So" and ch not in "\ufe0f\u200d"
    ).strip()


def _find_tag(name: str, tags: list[tuple[str, bool]]) -> tuple[str, bool] | None:
    for wanted in (name.strip(), _without_emoji(name)):
        for tag in tags:
            if tag[0] == wanted:
                return tag
    return None


def _unknown_tag(name: str, tags: list[tuple[str, bool]]) -> dict[str, Any]:
    return {
        "error": f'No tag is named "{name}"',
        # Handoff tags first, capped like the catalog the agent reads.
        "validTags": [t[0] for t in sorted(tags, key=lambda t: not t[1])][:MAX_CATALOG_TAGS],
        "instruction": TAG_NOT_FOUND,
    }


@tool
async def apply_customer_tag(name: str) -> dict[str, Any]:
    """Apply a workspace tag (by name) to the customer. May fire a handoff."""
    started = time.perf_counter()
    if not _get_customer_id() and _is_test_chat():
        # Nothing to write to: check the name against the real tags and
        # answer as a live chat would, so the owner can test handovers.
        tags = await _workspace_tags()
        if not tags:
            _log_call("apply_customer_tag", _truncate(name), "test_chat no_tags", 0)
            return {"error": "workspace tags unavailable", "instruction": HANDOFF_FAILED}
        tag = _find_tag(name, tags)
        _log_call("apply_customer_tag", _truncate(name), f"test_chat found={tag is not None}", 0)
        if tag is None:
            return _unknown_tag(name, tags)
        return {"ok": True, "preview": True, "triggeredHandoff": tag[1]}
    customer_id = await _ensure_customer_id()
    if not customer_id:
        _log_call("apply_customer_tag", _truncate(name), "no_context", 0)
        return {"error": "no customer context", "instruction": HANDOFF_UNAVAILABLE}
    conversation_id = _get_session_id()
    payload: dict[str, Any] = {"tagName": name}
    if conversation_id:
        payload["conversationId"] = conversation_id
    try:
        result = await ApiClient.get_instance().post(
            f"/system/customers/{customer_id}/tags/apply",
            payload,
        )
        triggered = (
            bool(result.get("triggeredHandoff")) if isinstance(result, dict) else False
        )
        _log_call(
            "apply_customer_tag",
            _truncate(name),
            f"ok handoff={triggered}",
            (time.perf_counter() - started) * 1000,
        )
        if not isinstance(result, dict):
            return {"data": result}
        if result.get("triggersHandoff") and not triggered:
            return {**result, "instruction": HANDOFF_FAILED}
        return result
    except ApiClientError as exc:
        _log_call(
            "apply_customer_tag",
            _truncate(name),
            "error",
            (time.perf_counter() - started) * 1000,
        )
        if exc.status_code == 404:
            # apps/api also 404s on a missing customer: only a name that is
            # not in the catalog is worth a retry with another name.
            tags = await _workspace_tags()
            if tags and _find_tag(name, tags) is None:
                return _unknown_tag(name, tags)
        return {"error": str(exc), "instruction": HANDOFF_FAILED}


@tool
async def remove_customer_tag(name: str) -> dict[str, Any]:
    """Remove a workspace tag (by name) from the customer."""
    started = time.perf_counter()
    customer_id = _get_customer_id()
    if not customer_id:
        _log_call("remove_customer_tag", _truncate(name), "no_context", 0)
        return {"error": "no customer context"}
    try:
        result = await ApiClient.get_instance().post(
            f"/system/customers/{customer_id}/tags/remove",
            {"tagName": name},
        )
        _log_call(
            "remove_customer_tag",
            _truncate(name),
            "ok",
            (time.perf_counter() - started) * 1000,
        )
        return result if isinstance(result, dict) else {"data": result}
    except ApiClientError as exc:
        _log_call(
            "remove_customer_tag",
            _truncate(name),
            "error",
            (time.perf_counter() - started) * 1000,
        )
        return {"error": str(exc)}


_MARKETING_ACTIONS = {"ASKED", "GRANTED", "PAUSED", "STOPPED"}


@tool
async def set_marketing_permission(
    action: str, reason: str, pause_days: int | None = None
) -> dict[str, Any]:
    """Record the one-time question about sending the customer offers, or
    their answer. `action`: ASKED right when you ask (if the result says
    alreadyAsked, do not ask), GRANTED when they say yes, PAUSED when they say
    not now (`pause_days`, default 30), STOPPED when they refuse for good.
    `reason`: a few words on what the customer said."""
    started = time.perf_counter()
    customer_id = await _ensure_customer_id()
    if not customer_id:
        _log_call("set_marketing_permission", _truncate(action), "no_context", 0)
        return {"error": "no customer context"}
    normalized = action.strip().upper()
    if normalized not in _MARKETING_ACTIONS:
        _log_call("set_marketing_permission", _truncate(action), "bad_action", 0)
        return {"error": f"action must be one of {sorted(_MARKETING_ACTIONS)}"}
    # The API caps reason at 500 chars and pauseDays at 1..365; an
    # out-of-range pause falls back to the API's default.
    payload: dict[str, Any] = {"action": normalized, "reason": reason[:500]}
    conversation_id = _get_session_id()
    if conversation_id:
        payload["conversationId"] = conversation_id
    if pause_days is not None and 1 <= pause_days <= 365:
        payload["pauseDays"] = pause_days
    try:
        result = await ApiClient.get_instance().post(
            f"/system/customers/{customer_id}/marketing/permission",
            payload,
        )
        _log_call(
            "set_marketing_permission",
            normalized,
            "ok",
            (time.perf_counter() - started) * 1000,
        )
        return result if isinstance(result, dict) else {"data": result}
    except ApiClientError as exc:
        _log_call(
            "set_marketing_permission",
            normalized,
            "error",
            (time.perf_counter() - started) * 1000,
        )
        return {"error": str(exc)}


@tool
async def schedule_followup(
    prompt: str,
    reason: str,
    delay_minutes: int | None = None,
    at: str | None = None,
) -> dict[str, Any]:
    """Schedule a proactive follow-up message to the user, either after
    `delay_minutes` or at the local time `at`. Give exactly one of the two.

    This is the only way to message the user later. Call it when the user asks
    to be reminded or contacted later, or when the follow-up rules warrant a
    check-in (e.g. confirm a payment 30 minutes later, or a delivery in 3
    days). Never promise a reminder without it.

    - `at`: for a clock time or a day ("tomorrow at 9", "Monday morning",
      "8pm tonight"). Local date and time as `YYYY-MM-DDTHH:mm`, no offset,
      worked out from the current time you were given. Pick a sensible hour
      for vague times (morning 09:00, afternoon 14:00, evening 19:00).
    - `delay_minutes`: only for a relative wait ("in 30 minutes", "in 2
      hours"). Never turn a clock time or a day into minutes yourself.

    `prompt` is the instruction for what to say/do when it fires; `reason` is a
    short slug used to identify and cancel this follow-up later (e.g.
    `payment_check`).
    """
    started = time.perf_counter()
    if (delay_minutes is None) == (at is None):
        return {"error": "give exactly one of delay_minutes or at"}
    ctx = _get_followup_context()
    if not ctx or not ctx.get("conversation_id"):
        _log_call("schedule_followup", _truncate(reason), "no_context", 0)
        return {"error": "no conversation context", "instruction": FOLLOWUP_UNAVAILABLE}
    when = {"at": at} if at is not None else {"delayMinutes": delay_minutes}
    try:
        result = await ApiClient.get_instance().post(
            "/system/followups",
            {
                "conversationId": ctx["conversation_id"],
                "chatbotId": ctx["chatbot_id"],
                "userId": ctx["user_id"],
                "providerId": ctx["provider_id"],
                "customerId": ctx["customer_id"],
                "contactPointId": ctx["contact_point_id"],
                **when,
                "prompt": prompt,
                "reason": reason,
                "triggerMessageId": ctx.get("trigger_message_id"),
            },
        )
        _log_call("schedule_followup", _truncate(reason), "ok",
                  (time.perf_counter() - started) * 1000)
        return result if isinstance(result, dict) else {"data": result}
    except ApiClientError as exc:
        _log_call("schedule_followup", _truncate(reason), "error",
                  (time.perf_counter() - started) * 1000)
        # A wall-clock time the API refused is the model's to fix, not a dead end.
        if at is not None and exc.status_code == 422:
            return {"error": str(exc), "instruction": FOLLOWUP_TIME_REJECTED}
        return {"error": str(exc), "instruction": FOLLOWUP_FAILED}


@tool
async def list_pending_followups() -> list[dict[str, Any]]:
    """List this conversation's pending follow-ups so you can cancel one whose
    need has already been met. Returns [{followup_id, reason, fires_in_minutes}]."""
    ctx = _get_followup_context()
    if not ctx or not ctx.get("conversation_id"):
        _log_call("list_pending_followups", "-", "no_context", 0)
        return []
    try:
        result = await ApiClient.get_instance().get(
            "/system/followups", {"conversationId": ctx["conversation_id"]}
        )
        items = result if isinstance(result, list) else []
        return [
            {
                "followup_id": i.get("followupId"),
                "reason": i.get("reason"),
                "fires_in_minutes": i.get("firesInMinutes"),
            }
            for i in items
        ]
    except ApiClientError:
        _log_call("list_pending_followups", "-", "error", 0)
        return []


@tool
async def cancel_followup(followup_id: str) -> dict[str, Any]:
    """Cancel a pending follow-up by its id (from list_pending_followups) once
    its need has been met, so it does not disturb the user."""
    ctx = _get_followup_context()
    if not ctx or not ctx.get("conversation_id"):
        _log_call("cancel_followup", _truncate(followup_id), "no_context", 0)
        return {"error": "no conversation context"}
    try:
        result = await ApiClient.get_instance().delete(
            f"/system/followups/{followup_id}",
            params={"conversationId": ctx["conversation_id"]},
        )
        return result if isinstance(result, dict) else {"cancelled": True}
    except ApiClientError as exc:
        return {"error": str(exc)}


def _turn_tool_results(runtime: Any) -> list[str]:
    """Text of what the operator's tools returned since the customer's last
    message: earlier turns are history, not a source."""
    messages = (getattr(runtime, "state", None) or {}).get("messages") or []
    results: list[str] = []
    for message in messages:
        if isinstance(message, HumanMessage):
            results = []
        elif isinstance(message, ToolMessage) and from_operator_tool(message.name):
            text = successful_result(message)
            if text is not None:
                results.append(text)
    return results


@tool
async def send_image(url: str, runtime: ToolRuntime) -> dict[str, Any]:
    """Send an image to the user as its own message, after any text you
    wrote before this call. `url` must be an image URL that appears in your
    instructions, knowledge base or a tool result from this turn; other URLs
    are rejected."""
    if not (
        in_tool_results(url, _turn_tool_results(runtime))
        or await is_known_image_url(_get_chatbot(), url)
    ):
        _log_call("send_image", _truncate(url), "rejected", 0)
        return {"ok": False, "reason": "Unknown image URL. Use one from your instructions, knowledge base or a tool result from this turn."}
    _log_call("send_image", _truncate(url), "ok", 0)
    return {"ok": True, "url": url}


async def _lookup_media(chatbot_id: str, media_id: str) -> dict[str, Any] | None:
    store = PgVectorStore(embedding_dimension=AppVars.RAG_EMBEDDING_DIMENSION)
    return await store.get_media(chatbot_id=chatbot_id, knowledge_item_id=media_id)


@tool
async def send_media(id: str) -> dict[str, Any]:
    """Send an image or file from your media library to the user as its own
    message, after any text you wrote before this call. `id` is an id listed
    in <media_library>; other ids are rejected."""
    chatbot = _get_chatbot()
    media = None
    if chatbot is not None:
        try:
            media = await _lookup_media(str(chatbot.id), id.strip())
        except Exception as exc:  # noqa: BLE001 (a failed lookup sends nothing)
            logger.warning("send_media lookup failed: %s", exc)
    if media is None:
        _log_call("send_media", _truncate(id), "rejected", 0)
        return {"ok": False, "reason": "Unknown media id. Use an id from <media_library>."}
    _log_call("send_media", _truncate(id), "ok", 0)
    mime = media["mime_type"]
    result: dict[str, Any] = {"ok": True, "url": media["url"], "media_type": mime}
    extension = MEDIA_DOC_TYPES.get(mime)
    if extension:
        # The owner's title, not the stored file name (storage names mangle
        # Vietnamese): what the customer sees on the file.
        title = media["title"]
        result["filename"] = title if title.lower().endswith(extension) else f"{title}{extension}"
    if media.get("size"):
        result["size"] = int(media["size"])
    return result


# return_direct: the turn stops at this call, so the model gets no further
# step in which to write a line anyway.
@tool(return_direct=True)
async def end_without_reply(reason: str = "") -> dict[str, Any]:
    """End this turn without sending the user anything. Use it only when the
    user's newest message is nothing but a thanks, ok, bye or a sticker that
    means one of those, after their question was already answered. Never use
    it when they ask something, want something (to buy, book, order or take
    an item), are unhappy or confused, or have not been answered yet, or
    when your last message asked them for something (an address, a phone
    number, a choice) they have not given, or asked them to confirm
    something: then reply, and ask again for what is missing or act on
    their yes. Also use it on a follow-up whose [Follow-up check] shows
    that what it was for has already happened (the booking is made, the
    payment confirmed). `reason` is a few words on why, for the staff."""
    _log_call(END_WITHOUT_REPLY, _truncate(reason), "ok", 0)
    return {"ok": True}


def _as_uuid(value: str | None) -> str | None:
    try:
        return str(UUID(str(value))) if value else None
    except ValueError:
        return None


# Mirrors apps/api OrderSystemSaveRequestDto, so a slip is caught here.
ORDER_MAX_ITEMS = 50


class OrderLine(BaseModel):
    name: str = Field(
        min_length=1, max_length=255, description="The product as agreed, e.g. 'Kem chống nắng SPF50'"
    )
    quantity: int = Field(default=1, ge=1)
    unit_price: int | None = Field(
        default=None,
        ge=0,
        description="Price of one unit as you quoted it, a whole number (150000 for 150.000đ). Leave it out when you quoted none.",
    )


def _order_status(close: bool, items: list[OrderLine], unsure: bool) -> str:
    """The status apps/api gives a saved order (OrderBotService)."""
    if unsure or any(line.unit_price is None for line in items):
        return "waits_for_check"
    return "confirmed" if close else "waits_for_staff"


def _order_preview(items: list[OrderLine], unsure: bool) -> dict[str, Any]:
    """save_order in the test chat: what a live chat would answer, saved nowhere."""
    return {
        "saved": True,
        "preview": True,
        "code": "DH-0000",
        "status": _order_status(_closes_orders(_get_chatbot()), items, unsure),
    }


def _closes_orders(chatbot: Any) -> bool:
    """The owner let the agent close orders itself ("Agent tự chốt đơn")."""
    profile = getattr(chatbot, "agent_profile", None) or {}
    return profile.get("closeOrders") == "self"


@tool
async def save_order(
    items: Annotated[list[OrderLine], Field(min_length=1, max_length=ORDER_MAX_ITEMS)],
    phone: Annotated[str | None, Field(max_length=32)] = None,
    address: Annotated[str | None, Field(max_length=500)] = None,
    note: Annotated[str | None, Field(max_length=1000)] = None,
    unsure: bool = False,
    replace_code: Annotated[str | None, Field(max_length=64)] = None,
) -> dict[str, Any]:
    """Save the order the customer just agreed to in the shop's order list.
    Call it once the customer clearly says yes to the order you read back,
    and only when no other tool places orders. If they change the order
    later in this chat, call it again with the whole order and the code it
    gave you as `replace_code`.

    `phone` and `address` are what the customer gave for this order. `note`
    is anything staff need (delivery time, gift wrap), never payment
    details. Set `unsure` when you are not sure of an item or a price.

    The result says whether the order is confirmed or waits for staff. Keep
    following your instructions for an order no tool places."""
    started = time.perf_counter()
    summary = _truncate(",".join(line.name for line in items))
    if not _get_customer_id() and _is_test_chat():
        # Nothing to save to: answer as a live chat would, so the owner can
        # test both "Khi khách chốt đơn" choices.
        _log_call("save_order", summary, "test_chat", 0)
        return _order_preview(items, unsure)
    customer_id = await _ensure_customer_id()
    if not customer_id:
        _log_call("save_order", summary, "no_context", 0)
        return {"error": "no customer context", "instruction": ORDER_NOT_SAVED}
    chatbot = _get_chatbot()
    payload: dict[str, Any] = {
        "items": [
            {
                "name": line.name,
                "quantity": line.quantity,
                **({"unitPrice": line.unit_price} if line.unit_price is not None else {}),
            }
            for line in items
        ],
        "close": _closes_orders(chatbot),
        "unsure": unsure,
    }
    for key, value in (
        ("phone", phone),
        ("address", address),
        ("note", note),
        ("replaceCode", replace_code),
        ("language", getattr(chatbot, "primary_language", None)),
    ):
        if value:
            payload[key] = value
    conversation_id = _as_uuid(_get_session_id())
    if conversation_id:
        payload["conversationId"] = conversation_id
    try:
        response = await ApiClient.get_instance().post(
            f"/system/customers/{customer_id}/orders",
            payload,
        )
    except ApiClientError as exc:
        _log_call("save_order", summary, "error", (time.perf_counter() - started) * 1000)
        # A body the API refused is the model's to fix, not a reason to hand over.
        rejected = getattr(exc, "status_code", None) == 400
        return {"error": str(exc), "instruction": ORDER_REJECTED if rejected else ORDER_NOT_SAVED}
    order = (response or {}).get("data") or {}
    _log_call("save_order", summary, "ok", (time.perf_counter() - started) * 1000)
    confirmed = order.get("status") == "CONFIRMED"
    return {
        "saved": True,
        "code": order.get("code"),
        "status": "confirmed" if confirmed else "waits_for_check" if order.get("needsReview") else "waits_for_staff",
    }


SYSTEM_TOOLS: list[Any] = [
    get_customer_field,
    list_customer_fields,
    set_customer_field,
    update_customer_profile,
    apply_customer_tag,
    remove_customer_tag,
    set_marketing_permission,
    schedule_followup,
    list_pending_followups,
    cancel_followup,
    save_order,
    send_image,
    send_media,
    end_without_reply,
]


# Annotated kept exported so static analyzers don't flag the import as unused if
# the file is refactored to pull state via Annotated[InjectedState, ...] later.
__all__ = ["SYSTEM_TOOLS", "Annotated"]
