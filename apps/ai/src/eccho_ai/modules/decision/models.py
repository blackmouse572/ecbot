from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

from eccho_ai.llm.usage import TokenUsage
from eccho_ai.modules.decision.constants import WRITE_STATE_MAX


class DecisionQuestion(BaseModel):
    # Decisions models answer typed primitives only; `text` extraction has its
    # own endpoint (chat model). `text` is still accepted for one release so an
    # apps/ai deploy can land before apps/api stops sending `text__*`; system-one
    # drops it before calling the Decisions API. Drop `text` once apps/api ships.
    type: Literal["choice", "noul", "text"]
    instructions: str = Field(min_length=1, max_length=2000)
    criteria: dict[str, str] | None = None

    @model_validator(mode="after")
    def _choice_needs_options(self) -> "DecisionQuestion":
        if self.type == "choice" and len(self.criteria or {}) < 2:
            raise ValueError("a choice question needs at least two criteria")
        return self


class DecisionRequest(BaseModel):
    state: str = Field(min_length=1, max_length=4000)
    questions: dict[str, DecisionQuestion] = Field(max_length=64)


class DecisionResponse(BaseModel):
    answers: dict[str, dict[str, Any]] = Field(default_factory=dict)
    # What the call spent, for apps/api to meter; None when no model ran.
    usage: TokenUsage | None = None
    model: str | None = None


class ExtractRequest(BaseModel):
    """Details to copy out of a state, keyed by id (context: /decision/extract)."""

    state: str = Field(min_length=1, max_length=4000)
    # id -> what the field should contain. Decisions models cannot write text,
    # so these run on a chat model instead of the Decisions API.
    fields: dict[str, str] = Field(min_length=1, max_length=64)


class ExtractResponse(BaseModel):
    # id -> the detail copied from the state; empty when the model failed.
    answers: dict[str, str] = Field(default_factory=dict)
    usage: TokenUsage | None = None
    model: str | None = None
    # True when the model call failed; `answers` is then empty. Lets apps/api
    # tell a failed extraction from a successful one that found no details.
    failed: bool = False


class WriteRequest(BaseModel):
    """A short shop message to draft: what to write, and what it is about."""

    instructions: str = Field(min_length=1, max_length=4000)
    state: str = Field(min_length=1, max_length=WRITE_STATE_MAX)


class WriteResponse(BaseModel):
    # Empty when the model failed: the caller says so to the person.
    text: str = ""
    usage: TokenUsage | None = None
    model: str | None = None
