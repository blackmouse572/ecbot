from datetime import UTC, datetime
from typing import Any, TypedDict

from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field, SkipValidation

from eccho_ai.llm.prompts.channel import ReplyChannel
from eccho_ai.models.chat import Chatbots


class AgentRequestContext(BaseModel):
    """
    Represents the per-request context injected into the LangChain agent graph.
    """
    model_config = {"arbitrary_types_allowed": True}

    # The resolved chatbot config, read by ChatbotConfigMiddleware to swap the
    # model / tools / system prompt per request. Held by reference (langgraph
    # does not copy the context). SkipValidation: it's a runtime-injected object,
    # not data to validate — pydantic must not build a nested SQLModel schema or
    # revalidate/copy the instance.
    chatbot: SkipValidation[Chatbots | None] = Field(default=None, repr=False)
    # The per-request dynamic toolset (operator tools + skills), resolved once
    # when the chatbot is loaded; both middleware hooks read this same list.
    tools: SkipValidation[list[StructuredTool] | None] = Field(default=None, repr=False)
    request_id: str | None = Field(default=None)
    chatbot_id: str = Field(default=...)
    conversation_id: str | None = Field(default=None)
    # OpenRouter `provider.sort` for this reply; None keeps its own routing.
    provider_sort: str | None = Field(default=None)
    # apps/api's workspace switch "Quản lý đơn hàng trong Ecbot": off,
    # save_order and its prompt lines are left out (ChatbotConfigMiddleware).
    orders_enabled: bool = Field(default=False)
    user_id: str | None = Field(default=None)
    provider_id: str | None = Field(default=None)
    # Customer-aware fields injected by apps/api when resolving the inbound
    # message. Optional for backward compatibility with non-platform callers.
    customer_id: str | None = Field(default=None)
    contact_point_id: str | None = Field(default=None)
    trigger_message_id: str | None = Field(default=None)
    # The last customer message this turn was built from. When set, newer
    # text messages are steered into the running turn (llm/agents/steering.py).
    steer_after_message_id: str | None = Field(default=None)
    # The message steering stopped at (attachment or guardrail block), so
    # later model calls of the turn do not fetch-and-screen it again.
    steer_stopped_at: str | None = Field(default=None)
    # IANA zones apps/api resolved for this conversation (#292): the business's
    # (agent -> deployment default) and the customer's (conversation -> agent).
    agent_timezone: str | None = Field(default=None)
    customer_timezone: str | None = Field(default=None)
    # The platform channel the reply goes out on (#channel note), or None
    # off-channel. Rendered per turn by ChatbotConfigMiddleware.
    channel: ReplyChannel | None = Field(default=None)
    # The turn's clock, fixed when the request arrives so every model call in
    # one turn (tool rounds included) sends the same bytes and keeps the cache.
    now: datetime = Field(default_factory=lambda: datetime.now(UTC))
    # The tool calls (name + arguments, see _tool_call_key) already made this
    # turn. ChatbotConfigMiddleware refuses an identical repeat, so a model that
    # re-issues one call cannot burn every tool round until the recursion limit
    # (#643). Lives on the per-request context, so each turn starts empty.
    tool_calls_made: SkipValidation[set[str]] = Field(default_factory=set, repr=False)
    # The turn's tool-round budget (apps/api's max_tool_iterations) and the
    # model calls made so far. ChatbotConfigMiddleware counts the calls and
    # turns tools off for the one after the last round, so the turn always
    # ends in text. Counted here, not in LangGraph supersteps: every
    # middleware node costs a superstep and silently shrank the budget.
    max_tool_rounds: int | None = Field(default=None)
    model_calls: int = Field(default=0)


class ToolExecutionRequest(TypedDict):
    '''
    Request to execute a tool
    Synced from apps/api/src/modules/tool/services/tool-execution.service.ts
    '''
    toolId: str
    actionName: str | None
    args: dict[str, Any]
    chatbotId: str | None
    conversationId: str | None
    correlationId: str


class ToolExecutionResponse(TypedDict):
    '''
    Response of a tool execution
    Synced from apps/api/src/modules/tool/services/http-tool-executor.service.ts
    '''
    invocationId: str
    status: str  # "success" | "error" | "timeout"
    result: dict[str, Any] | None
    errorMessage: str | None
    durationMs: int
