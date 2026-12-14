"""Pydantic schemas for the analytical Customer-tag classifier (#170)."""
from typing import Literal

from pydantic import BaseModel, Field, ValidationError, ValidationInfo, field_validator

from eccho_ai.llm.usage import TokenUsage

# ----- Request -----


class ClassifierMessage(BaseModel):
    role: Literal["user", "bot", "operator", "system"] = Field(
        ..., description="Who authored the message."
    )
    text: str = Field(..., description="Message text. May be empty for attachment-only messages.")
    ts: str = Field(..., description="ISO-8601 timestamp.")


class ClassifierTagDef(BaseModel):
    name: str = Field(..., description="Canonical tag name (catalog id).")
    emoji: str | None = Field(default=None, description="Optional decorative emoji.")
    description: str = Field(
        default="",
        description="Short explanation of when the tag applies. Used to ground the LLM.",
    )


class ClassifierProductGroup(BaseModel):
    id: str
    name: str


class ClassifierToolCall(BaseModel):
    """A tool call that succeeded in the conversation, as apps/api sends it."""

    name: str = Field(..., description="The tool action's name, e.g. create_reservation.")
    input: str = Field(default="", description="The arguments as JSON, cut short.")
    output: str = Field(default="", description="What the tool returned, cut short.")
    ts: str = Field(..., description="ISO-8601 timestamp.")


FactKind = Literal["ALLERGY_DIET", "PREFERENCE", "COMPANION", "CONTACT", "OTHER"]


class ClassifierFact(BaseModel):
    """A fact the shop remembers about the customer ("Ghi nhớ")."""

    id: str
    kind: FactKind = "OTHER"
    text: str
    locked: bool = Field(
        default=False,
        description="Staff wrote or edited it: the classifier never changes it.",
    )


class ClassifyRequest(BaseModel):
    customer_id: str
    conversation_id: str
    recent_messages: list[ClassifierMessage] = Field(
        default_factory=list,
        description="Oldest-first slice of recent messages.",
    )
    available_tags: list[ClassifierTagDef] = Field(
        default_factory=list,
        description=(
            "The non-handoff analytical tag catalog for the workspace. "
            "Handoff-trigger tags are filtered out on the apps/api side and must "
            "never appear here."
        ),
    )
    current_tags: list[str] = Field(
        default_factory=list,
        description="Tag names currently assigned to the Customer.",
    )
    current_summary: str = Field(
        default="",
        description="The customer's profile summary before this conversation.",
    )
    conversation_summary: str = Field(
        default="",
        description=(
            "The rolling summary of this conversation's messages older than "
            "`recent_messages`."
        ),
    )
    product_groups: list[ClassifierProductGroup] = Field(
        default_factory=list,
        description="The shop's product groups, for the marketing signals.",
    )
    tool_calls: list[ClassifierToolCall] = Field(
        default_factory=list,
        description="Oldest-first tool calls that succeeded in this conversation.",
    )
    current_facts: list[ClassifierFact] = Field(
        default_factory=list,
        description="The facts the shop remembers about the customer now.",
    )
    removed_facts: list[str] = Field(
        default_factory=list,
        description="Texts of facts staff deleted: never add them back.",
    )


# ----- Response -----


class MarketingSignal(BaseModel):
    """One thing the customer said that moves their marketing labels (#500)."""

    kind: Literal["interest", "asked_price", "later", "complaint", "hostile"] = Field(
        ...,
        description=(
            '"interest": asked about the shop or a product group. '
            '"asked_price": asked the price, shipping fee or how to order. '
            '"later": postponed a product group ("để sau"). '
            '"complaint": unhappy, without insults. '
            '"hostile": insulted or threatened people.'
        ),
    )
    product_group: str = Field(
        default="",
        description="Exact name from the product groups list, or empty.",
    )
    defer_days: int | None = Field(
        default=None,
        description='"later" only: 60, or 90 when the customer says a longer time.',
    )
    message_index: int = Field(
        ..., description="The #number of the customer message it comes from."
    )
    quote: str = Field(
        default="", description="The customer's own words, up to 200 characters."
    )


class Purchase(BaseModel):
    """A tool call that placed a booking or an order for the customer."""

    tool_call_index: int = Field(..., description="The #number of the tool call.")
    code: str = Field(
        default="",
        description="The booking or order code exactly as the tool returned it, or empty.",
    )
    summary: str = Field(
        default="",
        description="What was booked or ordered, in the conversation's language, short.",
    )


class ChatPurchase(BaseModel):
    """A sale the customer closed in the chat itself, with no tool placing it."""

    message_index: int = Field(
        ...,
        description="The #number of the customer or staff message that shows the sale.",
    )
    confidence: Literal["clear", "maybe"] = Field(
        ...,
        description=(
            '"clear": the customer bought (committed with the details the shop needs, '
            "paid, received the goods, or staff confirmed it). "
            '"maybe": ready to buy, but the deal moved off the chat or stopped before the details.'
        ),
    )
    summary: str = Field(
        default="",
        description="What was bought or booked, in the conversation's language, short.",
    )


class CustomerPhone(BaseModel):
    """The customer's own phone number, typed in the chat."""

    message_index: int = Field(
        ..., description="The #number of the customer message with the number."
    )
    phone: str = Field(..., description="The number as the customer wrote it.")


class UnansweredQuestion(BaseModel):
    """A customer question about the shop that the bot could not answer."""

    message_index: int = Field(
        ..., description="The #number of the customer message it comes from."
    )
    question: str = Field(
        ...,
        description="The question as one short standalone sentence, in the conversation's language.",
    )


class FactChange(BaseModel):
    """One change to what the shop remembers about the customer."""

    action: Literal["add", "update", "remove"]
    fact_id: str = Field(
        default="", description="update/remove: the id of the current fact."
    )
    kind: FactKind | None = Field(
        default=None,
        description=(
            "add: required. update: only when the kind changed. "
            '"ALLERGY_DIET": allergy, diet, food they never eat. '
            '"PREFERENCE": taste, seating, size, style they like. '
            '"COMPANION": who they come with or buy for. '
            '"CONTACT": how to reach or address them. '
            '"OTHER": any other lasting fact.'
        ),
    )
    text: str = Field(
        default="",
        description="add/update: the fact as one short line in the customer's language.",
    )
    message_index: int = Field(
        ..., description="The #number of the customer message it comes from."
    )


class ClassifyResponse(BaseModel):
    """Schema bound to LangChain's `with_structured_output` for the LLM."""

    tags_to_add: list[str] = Field(
        default_factory=list,
        description="Tag names from `available_tags` that should be applied.",
    )
    tags_to_remove: list[str] = Field(
        default_factory=list,
        description="Tag names from `current_tags` that no longer fit.",
    )
    profile_summary: str = Field(
        default="",
        description="One paragraph (~50 tokens) describing who this customer is and how staff talk to them.",
    )
    marketing_signals: list[MarketingSignal] = Field(
        default_factory=list,
        description="What the customer said that moves their marketing labels.",
    )
    purchases: list[Purchase] = Field(
        default_factory=list,
        description="Tool calls that placed a booking or an order for the customer.",
    )
    chat_purchase: ChatPurchase | None = Field(
        default=None,
        description="A sale closed in the chat with no tool placing it, or null.",
    )
    customer_phone: CustomerPhone | None = Field(
        default=None,
        description="The customer's own phone number typed in the chat, or null.",
    )
    unanswered_questions: list[UnansweredQuestion] = Field(
        default_factory=list,
        description="Customer questions about the shop that the bot could not answer.",
    )
    fact_changes: list[FactChange] = Field(
        default_factory=list,
        description="Changes to the lasting facts the shop remembers about the customer.",
    )
    followup_hour: int | None = Field(
        default=None,
        description=(
            "Hour of day (0-23) the customer said they would come back to a "
            "product they asked about, or null."
        ),
    )

    @field_validator("followup_hour", mode="before")
    @classmethod
    def _drop_bad_hour(cls, value: object) -> object:
        # A wrong hour costs only itself: apps/api then picks the time.
        if isinstance(value, int) and not isinstance(value, bool) and 0 <= value <= 23:
            return value
        return None

    @field_validator("chat_purchase", mode="before")
    @classmethod
    def _drop_bad_chat_purchase(cls, value: object) -> object:
        # A sale filled wrong costs only itself.
        if value is None or isinstance(value, ChatPurchase):
            return value
        try:
            return ChatPurchase.model_validate(value)
        except ValidationError:
            return None

    @field_validator("customer_phone", mode="before")
    @classmethod
    def _drop_bad_phone(cls, value: object) -> object:
        # A number filled wrong costs only itself.
        if value is None or isinstance(value, CustomerPhone):
            return value
        try:
            return CustomerPhone.model_validate(value)
        except ValidationError:
            return None

    @field_validator(
        "marketing_signals",
        "purchases",
        "unanswered_questions",
        "fact_changes",
        mode="before",
    )
    @classmethod
    def _drop_malformed_items(cls, items: object, info: ValidationInfo) -> object:
        # One item the model fills wrong costs only itself, not the tags and
        # summary of the whole answer.
        if not isinstance(items, list):
            return items
        model = {
            "marketing_signals": MarketingSignal,
            "purchases": Purchase,
            "unanswered_questions": UnansweredQuestion,
            "fact_changes": FactChange,
        }[info.field_name]
        kept = []
        for item in items:
            try:
                kept.append(model.model_validate(item))
            except ValidationError:
                continue
        return kept


class MarketingSignalResult(MarketingSignal):
    """A checked signal, with the product group's id for apps/api. A
    complaint never gets this far."""

    kind: Literal["interest", "asked_price", "later", "hostile"]
    product_group_id: str | None = None


class ClassifyResult(ClassifyResponse):
    """What the endpoint returns: the model's answer plus what it spent, for
    apps/api to meter. Kept off `ClassifyResponse` so the LLM never sees it."""

    marketing_signals: list[MarketingSignalResult] = Field(default_factory=list)
    # The customer was unhappy in a message: apps/api sends them no nudge.
    customer_upset: bool = False
    usage: TokenUsage | None = None
    model: str | None = None
