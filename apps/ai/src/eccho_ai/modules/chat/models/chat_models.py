from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

from eccho_ai.llm.prompts.channel import ReplyChannel


class AttachmentData(BaseModel):
    attachment_id: str = Field(..., description="The unique identifier of the attachment.")
    preview_url: Optional[str] = Field(default=None, description="A URL for previewing the attachment, if applicable.")


class ActionEditableForm(BaseModel):
    field_name: str = Field(..., description="The unique identifier of the form field.")
    value: Any = Field(default=None, description="The value of the form field, if applicable.")


class ActionDataRequest(BaseModel):
    selected_option: Optional[str] = Field(default=None, description="The unique identifier of the selected action option, if applicable.")
    updated_form: Optional[list[ActionEditableForm]] = Field(default=None, description="A dictionary containing form field ids and their corresponding user input values, if applicable.")


class ActionDataResponse(BaseModel):
    options: Optional[list[str]] = Field(default=None, description="A list of action options for the user to choose from, if applicable.")
    preview_form: Optional[list[ActionEditableForm]] = Field(default=None, description="A list of form items for form-based actions.")


class ChatHistoryMessage(BaseModel):
    role: Literal["user", "assistant"] = Field(..., description="Who authored this turn.")
    content: str = Field(..., description="The message text.")


class ImageToDescribe(BaseModel):
    id: str = Field(..., description="apps/api's id for the image, echoed back with its description.")
    url: str = Field(..., description="A URL apps/ai can fetch the image from (stored images are signed).")
    kind: Literal["image", "sticker"] = Field(
        "image", description="A sticker is read for what the sender means by it, not described like a photo."
    )


class DescribeImagesRequest(BaseModel):
    chatbot_id: str = Field(..., description="Chatbot whose catalog images and guardrail apply.")
    images: list[ImageToDescribe] = Field(..., description="The burst's images, in order.")


class ChatRequest(BaseModel):
    """
    ChatRequestData represents the data required to process a chat request, including the user's message and any relevant metadata.
    """
    chatbot_id: str = Field(..., description="The unique identifier of the chatbot config.")
    message: Optional[str] = Field(None, description="The user's message to be processed by the chat agent.")
    history: Optional[list[ChatHistoryMessage]] = Field(default=None, description="Prior conversation turns injected by apps/api (the message source of truth). The agent is stateless, so context is supplied each request.")
    summary: Optional[str] = Field(default=None, description="apps/api's rolling summary of the conversation before `history`.")
    attachments: Optional[list[AttachmentData]] = Field(None, description="A list of attachment ids or identifiers associated with the message.")
    conversation_id: Optional[str] = Field(default=None, description="Conversation ID to maintain context across multiple messages, if applicable.")
    user_id: Optional[str] = Field(default=None, description="Useful for personalization and context management.")
    provider_id: Optional[str] = Field(default=None, description="The provider/agent handling the chat request (apps/api account id).")
    action: Optional[ActionDataRequest] = Field(None, description="Action data if the message is a response to a previous action.")
    chat_session_id: Optional[str] = Field(None, description="The unique identifier of the chat session, created if not provided.")
    customer_id: Optional[str] = Field(None, description="The Customer record the sender resolves to (apps/api).")
    contact_point_id: Optional[str] = Field(None, description="The ContactPoint linking sender→Customer (apps/api).")
    trigger_message_id: Optional[str] = Field(default=None, description="apps/api message id that triggered this turn; attached to a scheduled followup so the UI can link back.")
    steer_after_message_id: Optional[str] = Field(default=None, description="apps/api id of the last customer message this turn was built from. When set, the customer's newer text messages are steered into the running turn and reported as `data-steered` parts.")
    agent_timezone: Optional[str] = Field(None, description="IANA zone of the business, resolved by apps/api (agent timezone, else the deployment default).")
    customer_timezone: Optional[str] = Field(None, description="IANA zone of the customer, resolved by apps/api (conversation timezone, else the agent's).")
    max_tool_iterations: Optional[int] = Field(None, ge=1, le=50, description="Caps the agent's tool-call rounds this turn; counted by ChatbotConfigMiddleware, which turns tools off for the call after the last round. Defaults to 10 when omitted.")
    provider_sort: Optional[Literal["price", "throughput", "latency"]] = Field(None, description="How OpenRouter picks the provider for this reply (its `provider.sort`). Omitted, the install's OPENROUTER_PROVIDER_SORT applies, else OpenRouter's own routing.")
    channel: Optional[ReplyChannel] = Field(None, description="The platform channel the reply goes out on (its adapter's reply shape), for the per-turn <channel> note. Omitted off-channel (test chat).")
    orders_enabled: bool = Field(False, description="apps/api's workspace switch for managing orders in Ecbot. Off (or omitted), the agent gets no save_order tool and no prompt lines about it.")


class ChatResponse(BaseModel):
    response: str = Field(..., description="The response message generated by the chat agent.")
    attachments: Optional[list[AttachmentData]] = Field(default=None, description="A list of attachment ids or identifiers associated with the response, if any.")
    metadata: Optional[dict[str, Any]] = Field(default=None, description="Additional metadata related to the chat response, if any.")


class SummaryMessage(BaseModel):
    role: Literal["customer", "bot", "operator"] = Field(..., description="Who wrote the message.")
    text: str = Field(..., description="The message text, with notes on its attachments.")


class SummarizeRequest(BaseModel):
    chatbot_id: str = Field(..., description="Chatbot whose input guardrail screens the new summary.")
    previous_summary: Optional[str] = Field(default=None, description="The summary so far, of the messages before `messages`.")
    messages: list[SummaryMessage] = Field(..., description="The messages to fold in, oldest first.")


class PromiseCheckRequest(BaseModel):
    chatbot_id: str = Field(..., description="Chatbot whose input guardrail screens the correction.")
    customer_message: Optional[str] = Field(default=None, description="The customer's message this reply answers.")
    reply: str = Field(..., description="The reply text the customer got this turn.")
    tool_results: list[str] = Field(default_factory=list, description="One line per tool call this turn (apps/api tool notes), oldest first.")


class HandoverMessage(BaseModel):
    role: Literal["customer", "bot", "staff", "note"] = Field(..., description="Who wrote it.")
    text: str = Field(..., description="The message text.")


class HandoverBriefRequest(BaseModel):
    language: Optional[str] = Field(default=None, description="Staff language: the agent's primary language code (any chatbot language, e.g. vi, en, fr). Unset means Vietnamese.")
    reason: Optional[str] = Field(default=None, description="Why the chat was handed over.")
    messages: list[HandoverMessage] = Field(..., description="The chat's newest messages, oldest first.")
