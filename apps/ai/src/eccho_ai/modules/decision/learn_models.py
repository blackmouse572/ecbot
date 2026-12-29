"""Request and event shapes for `/decision/learn` (the agent builder learns a
shop from the channels its owner picks)."""

from typing import Any, Literal

from pydantic import BaseModel, Field

from eccho_ai.llm.usage import TokenUsage
from eccho_ai.modules.decision.learn_constants import (
    LEARN_MESSAGE_MAX,
    LEARN_MESSAGES_MAX,
    LEARN_SOURCES_MAX,
)
from eccho_ai.modules.decision.models import DecisionQuestion


class LearnMessage(BaseModel):
    """One line the model may learn from. `profile` lines are the channel's
    own details (about, hours, address); `shop` lines are the shop's replies;
    `customer` lines are context only and never a source of a fact."""

    id: str = Field(min_length=1, max_length=64)
    role: Literal["profile", "shop", "customer"]
    text: str = Field(min_length=1, max_length=LEARN_MESSAGE_MAX)
    # Which chat of the channel the line is in; profile lines have none.
    chat: int | None = None


class LearnSource(BaseModel):
    """One picked channel, already read and trimmed by apps/api."""

    id: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=200)
    platform: str = Field(min_length=1, max_length=40)
    messages: list[LearnMessage] = Field(max_length=LEARN_MESSAGES_MAX)


class LearnRequest(BaseModel):
    sources: list[LearnSource] = Field(min_length=1, max_length=LEARN_SOURCES_MAX)
    # The builder's typed questions (business type, personality, goals...),
    # built by apps/api from @repo/agent-blueprint like `system-one`'s.
    questions: dict[str, DecisionQuestion] = Field(max_length=80)
    # The builder's text details (name, hours, address...), like `extract`'s.
    fields: dict[str, str] = Field(max_length=64)
    # What the greeting should do; None skips the write step.
    greeting: str | None = Field(default=None, max_length=2000)


class LearnedFact(BaseModel):
    value: str
    # The words the fact was read from, copied from the line `message_id` names.
    quote: str
    message_id: str
    # True when the strong pass (step 6) found it.
    escalated: bool = False


class LearnResult(BaseModel):
    answers: dict[str, dict[str, Any]] = Field(default_factory=dict)
    facts: dict[str, LearnedFact] = Field(default_factory=dict)
    greeting: str = ""
    # Question and field ids the strong pass looked at again.
    escalated: list[str] = Field(default_factory=list)


class LearnUsage(BaseModel):
    step: str
    model: str
    usage: TokenUsage


class LearnEvent(BaseModel):
    """One NDJSON line of the `/decision/learn` stream."""

    type: Literal["step", "usage", "result", "error"]
    step: str | None = None
    status: Literal["running", "done", "skipped", "failed"] | None = None
    usage: LearnUsage | None = None
    result: LearnResult | None = None
