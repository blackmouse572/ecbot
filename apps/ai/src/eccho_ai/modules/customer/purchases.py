"""Bookings and orders the classifier reads from the conversation.

A purchase moves the customer's journey stage to "Mua 1 lần" in apps/api.
`purchases` points at a tool call that succeeded. `chat_purchase` is a sale
closed in the chat itself (most shops take orders by hand): it must point at
a customer or staff message, never at the bot's own words.
"""

from eccho_ai.modules.customer.models import ChatPurchase, ClassifyRequest, Purchase

MAX_CODE_LEN = 64  # apps/api's order code column
MAX_SUMMARY_LEN = 120

PROMPT_SECTION = """\
Bookings and orders:
7. Fill `purchases` with the tool calls (the "Tool calls that succeeded"
   list) that PLACED a booking, reservation, appointment or order for this
   customer: the shop's system accepted it, for example it returned a
   booking code or a confirmed status. Not lookups, availability or price
   checks, cancellations, or anything a later tool call cancelled. Each item:
   - `tool_call_index`: the #number of that tool call.
   - `code`: the booking or order code exactly as the tool returned it, or ""
     when there is none.
   - `summary`: what was booked or ordered, in the conversation's language,
     under 100 characters ("Đặt bàn 10 người 19:00 02/12").
   Never add an item for a booking the customer or the bot only talked
   about. When there are no tool calls or none placed anything, return an
   empty list.
7b. Many shops take orders by hand in the chat, with no tool. When no tool
   call placed it, set `chat_purchase` if the customer bought or booked in
   this conversation:
   - `confidence` "clear": the customer committed and gave what the shop
     needs to deliver (name, phone, address, size...), paid or sent a
     transfer receipt, says they received the goods ("nhận hàng rồi",
     also when they then complain or ask to exchange or return), or staff ([operator]) confirmed the
     order or booking.
   - `confidence` "maybe": the sale may have finished outside this chat:
     staff moved it to Zalo, a phone call or the store, or the customer
     ready to buy left a phone number for the shop to call.
   - `message_index`: the #number of the [user] or [operator] message that
     shows it. The bot's own words never count: it cannot place an order
     without a tool, so "đã lên đơn" or "order placed" from [bot] alone is
     not a sale.
   - `summary`: what was bought or booked, in the conversation's language,
     under 100 characters ("2 hộp serum vitamin C").
   Leave it null when the customer only asked, said they would think, check
   or buy later, cancelled, stopped answering when asked for their details,
   or when `purchases` already has the sale.
"""


def check_purchases(req: ClassifyRequest, purchases: list[Purchase]) -> list[Purchase]:
    """Keeps purchases that point at a tool call, once each. A code must be in
    that call's output: it becomes the shop's order code."""
    kept: list[Purchase] = []
    seen: set[int] = set()
    for purchase in purchases:
        index = purchase.tool_call_index
        if not 0 <= index < len(req.tool_calls) or index in seen:
            continue
        code = purchase.code.strip()
        if code and code.casefold() not in req.tool_calls[index].output.casefold():
            continue
        if len(code) > MAX_CODE_LEN:
            code = ""
        seen.add(index)
        kept.append(
            Purchase(
                tool_call_index=index,
                code=code,
                summary=purchase.summary.strip()[:MAX_SUMMARY_LEN],
            )
        )
    return kept


def format_tool_calls(req: ClassifyRequest) -> str:
    if not req.tool_calls:
        return "(none)"
    return "\n".join(
        f"#{index} {call.name} {call.input} -> {call.output}"
        for index, call in enumerate(req.tool_calls)
    )


def check_chat_purchase(
    req: ClassifyRequest, sale: ChatPurchase | None, purchases: list[Purchase]
) -> ChatPurchase | None:
    """Keeps a chat sale that points at a customer or staff message, when no
    tool call already placed the purchase."""
    if sale is None or purchases:
        return None
    index = sale.message_index
    if not 0 <= index < len(req.recent_messages):
        return None
    if req.recent_messages[index].role not in ("user", "operator"):
        return None
    return ChatPurchase(
        message_index=index,
        confidence=sale.confidence,
        summary=sale.summary.strip()[:MAX_SUMMARY_LEN],
    )
