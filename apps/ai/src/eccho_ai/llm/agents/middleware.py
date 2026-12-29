"""Per-request agent configuration via LangChain middleware.

One shared agent is compiled once; this middleware customizes it per request
from the chatbot config carried on the runtime context — swapping the model,
injecting the chatbot's operator tools, rendering its system prompt, and
prefixing the turn's current time (#285) and open/closed status (#289) onto the
newest human message.

Async hooks (`awrap_*`) are required: the app invokes the agent asynchronously
(`ainvoke` / `astream_events`), and the sync hooks raise under async invocation.
Both hooks are needed — `awrap_model_call` injects the dynamic operator tools and
`awrap_tool_call` teaches the agent how to execute them (tools not present in the
initial `create_agent` config are otherwise unexecutable). `awrap_tool_call` also
refuses a call the turn already made with the same arguments (#643).
"""
from __future__ import annotations

import json
from typing import Any

import openai
from langchain.agents.middleware import AgentMiddleware, AgentState
from langchain_core.messages import HumanMessage, ToolMessage

from eccho_ai.core.app_logger import get_logger
from eccho_ai.core.variables import AppVars
from eccho_ai.llm.prompts.channel import render_channel
from eccho_ai.llm.prompts.current_time import (
    render_current_time,
    with_current_time,
    zone,
)
from eccho_ai.llm.prompts.loader import render_system_prompt
from eccho_ai.llm.prompts.opening_hours import render_opening_hours
from eccho_ai.llm.providers.chat_model import (
    PROVIDER_FILTERS,
    build_chat_model,
    is_openrouter_model,
    usable_chat_model,
)
from eccho_ai.llm.tools.constants import REPEATED_TOOL_CALL, TOOL_ROUNDS_USED_UP
from eccho_ai.modules.chat.models.agent_models import AgentRequestContext

logger = get_logger(__name__)


def _context_from(request) -> object | None:
    runtime = getattr(request, "runtime", None)
    return getattr(runtime, "context", None)


def _tool_call_key(tool_call: Any) -> str:
    """What makes two calls the same call: the tool's name and its arguments."""
    return json.dumps(
        [tool_call.get("name"), tool_call.get("args") or {}],
        sort_keys=True,
        default=str,
    )


def _repeated_tool_message(tool_call: Any) -> ToolMessage:
    """The message that stands in for a call the turn has already made."""
    name = tool_call.get("name")
    return ToolMessage(
        content=REPEATED_TOOL_CALL.format(name=name),
        tool_call_id=tool_call["id"],
        name=name,
    )


def _block_repeated_call(context: Any, tool_call: Any) -> ToolMessage | None:
    """Record this call; return the stand-in message when it repeats the turn.

    A model that re-issues one call (same tool, same arguments) would otherwise
    spend every tool round on it and end the turn at `recursion_limit` — the
    observed 51K-token, 65 s `GraphRecursionError` turns (#643). The call is
    recorded before it runs, so duplicates emitted in the same parallel batch
    are caught too. Everything stays inside the existing graph and its
    `recursion_limit`: no extra middleware node, so no superstep is spent.
    """
    made = getattr(context, "tool_calls_made", None)
    if made is None:  # no per-request context: nothing to dedupe against
        return None
    key = _tool_call_key(tool_call)
    if key not in made:
        made.add(key)
        return None
    logger.info("repeated_tool_call_blocked", tool=tool_call.get("name"))
    return _repeated_tool_message(tool_call)


def _past_round_cap(context: Any) -> bool:
    """Count this model call; True when the turn's tool rounds are used up.

    With N rounds allowed, calls 1..N may call tools and call N+1 must answer.
    Counted on the per-request context rather than derived from LangGraph
    supersteps, so middleware nodes cannot shrink the budget.
    """
    cap = getattr(context, "max_tool_rounds", None)
    if not isinstance(cap, int):
        return False
    context.model_calls += 1
    return context.model_calls > cap


def _without_tool_calls(response: Any) -> Any:
    """Drop tool calls a provider made despite tool_choice "none": the text is
    kept and, with no tool call left, the graph ends the turn."""
    for message in getattr(response, "result", None) or []:
        if getattr(message, "tool_calls", None):
            logger.warning("tool_call_past_round_cap_dropped", count=len(message.tool_calls))
            message.tool_calls = []
            message.content = _text_only(message.content)
    return response


def _text_only(content: Any) -> Any:
    """Anthropic-style content lists carry tool_use blocks next to the text."""
    if isinstance(content, list):
        return [b for b in content if not (isinstance(b, dict) and b.get("type") == "tool_use")]
    return content


def _with_sticky_session(model, conversation_id: str | None):
    """Pin a conversation to one OpenRouter provider endpoint so its prompt cache
    can actually be hit — without a session id, turns may land on a different
    endpoint with a cold cache.

    Merges into `extra_body` rather than replacing it: the payload merge is
    shallow, so overwriting would drop the `cache_control` that `build_chat_model`
    sets for Anthropic. Copies rather than mutates — the model is an lru_cache'd
    client shared by every request. `.bind()` is avoided on purpose: it returns a
    RunnableBinding, which is not a chat model the agent can call `bind_tools` on.
    """
    if not conversation_id or not is_openrouter_model(model):
        return model
    return model.model_copy(
        update={"extra_body": {**(model.extra_body or {}), "session_id": conversation_id}}
    )


def _with_provider_routing(model, sort: str | None):
    """Filter OpenRouter's providers for this model by PROVIDER_FILTERS and,
    when `sort` is set, rank the rest by it ("throughput" is the fastest; perf
    review 2026-11-13). Merged into `extra_body` and copied, like the sticky
    session."""
    if "extra_body" not in type(model).model_fields or not is_openrouter_model(model):
        return model  # not an OpenRouter client (another provider, test doubles)
    provider = {"sort": sort, **PROVIDER_FILTERS} if sort else dict(PROVIDER_FILTERS)
    return model.model_copy(
        update={"extra_body": {**(model.extra_body or {}), "provider": provider}}
    )


def _without_provider_routing(model):
    """The same client with no `provider` block, for the reply that must go
    out when no provider passes PROVIDER_FILTERS. `build_chat_model` sets the
    filters itself, so the retry has to take them off, not just skip adding
    them."""
    if "extra_body" not in type(model).model_fields or not is_openrouter_model(model):
        return model  # not an OpenRouter client (another provider, test doubles)
    body = {k: v for k, v in (model.extra_body or {}).items() if k != "provider"}
    return model.model_copy(update={"extra_body": body or None})


def _turn_context(context: AgentRequestContext) -> str:
    """The clock, then the open/closed status when the agent has weekly hours
    (#289), then the channel the reply goes out on. Hours are the business's,
    so they use the agent zone; only the clock adds the customer's zone (#292)."""
    agent_tz = zone(context.agent_timezone)
    customer_tz = zone(context.customer_timezone or context.agent_timezone)
    blocks = [
        render_current_time(context.now, agent_tz, customer_tz),
        render_opening_hours(context.chatbot, context.now, agent_tz),
        render_channel(getattr(context, "channel", None)),
    ]
    return "\n".join(b for b in blocks if b)


def _saves_orders(context: AgentRequestContext, chatbot: Any) -> bool:
    """save_order and its prompt lines are offered only to an agent that takes
    orders, in a workspace that manages orders in Ecbot (apps/api's switch)."""
    if not getattr(context, "orders_enabled", False):
        return False
    profile = getattr(chatbot, "agent_profile", None) or {}
    return "take_orders" in (profile.get("goals") or [])


# Models that refused CHAT_REASONING_EFFORT ("Reasoning is mandatory"): their
# replies go out with the model's own default, without a refused try first.
_MUST_THINK: set[str] = set()


def _must_think(exc: openai.BadRequestError) -> bool:
    return "reasoning is mandatory" in str(exc).lower()


class ChatbotConfigMiddleware(AgentMiddleware[AgentState[Any], AgentRequestContext]):
    async def awrap_model_call(self, request, handler):
        context = _context_from(request)
        chatbot = getattr(context, "chatbot", None)
        if chatbot is not None:
            model_name = usable_chat_model(chatbot.model_text_name)
            effort = AppVars.CHAT_REASONING_EFFORT or None
            if model_name in _MUST_THINK:
                effort = None
            calls = context.model_calls
            try:
                return await self._call(request, handler, context, chatbot, model_name, effort)
            except openai.BadRequestError as exc:
                if effort is None or not _must_think(exc):
                    raise
                logger.info("reasoning_mandatory", model=model_name)
                _MUST_THINK.add(model_name)
                # The refused try was no round: count the retry as the same call.
                context.model_calls = calls
                return await self._call(request, handler, context, chatbot, model_name, None)
        return await handler(request)

    async def _call(self, request, handler, context, chatbot, model_name, effort):
        injected = getattr(context, "tools", None) or []
        model = build_chat_model(
            model_text_name=model_name,
            temperature=chatbot.model_temperature,
            max_tokens=chatbot.max_tokens,
            reasoning_effort=effort,
        )
        sticky = _with_sticky_session(model, getattr(context, "conversation_id", None))
        orders = _saves_orders(context, chatbot)
        builtin = [t for t in request.tools if orders or getattr(t, "name", None) != "save_order"]
        request = request.override(
            model=_with_provider_routing(sticky, getattr(context, "provider_sort", None)),
            tools=[*builtin, *injected],
            system_prompt=render_system_prompt(chatbot, orders=orders),
            messages=with_current_time(request.messages, _turn_context(context)),
        )
        final = _past_round_cap(context)
        if final:
            # Tools stay declared (providers reject tool results in the
            # history without them) but cannot be called. The note goes
            # last, where the model heeds it (a system-prompt note left
            # Claude Haiku answering empty in 4 of 5 stress runs), and
            # keeps the cached prefix intact. It is not saved to the turn.
            logger.info("tool_round_cap_reached", rounds=context.max_tool_rounds)
            request = request.override(
                tool_choice="none",
                messages=[*request.messages, HumanMessage(content=TOOL_ROUNDS_USED_UP)],
            )
        try:
            response = await handler(request)
        except openai.NotFoundError:
            # No provider of this model passes the filters: reply anyway.
            logger.warning("provider_filters_unmet", model=chatbot.model_text_name)
            response = await handler(request.override(model=_without_provider_routing(sticky)))
        return _without_tool_calls(response) if final else response

    async def awrap_tool_call(self, request, handler):
        context = _context_from(request)
        repeated = _block_repeated_call(context, request.tool_call)
        if repeated is not None:
            return repeated
        injected = getattr(context, "tools", None) or []
        by_name = {t.name: t for t in injected}
        tool = by_name.get(request.tool_call["name"])
        if tool is not None:
            return await handler(request.override(tool=tool))
        return await handler(request)
