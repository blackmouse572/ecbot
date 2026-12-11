"""Bookings and orders the classifier reads from the conversation's tool calls.

A purchase moves the customer's journey stage to "Mua 1 lần" in apps/api, so
it must point at a tool call that succeeded. A sale closed in chat with no
tool is a chat purchase instead.
"""

import unicodedata
from datetime import UTC, datetime

from eccho_ai.modules.customer.models import (
    ChatPurchase,
    ChatPurchaseResult,
    ClassifyRequest,
    Purchase,
)

MAX_CODE_LEN = 64  # apps/api's order code column
MAX_SUMMARY_LEN = 120
MAX_QUOTE_LEN = 200
MAX_CHAT_PURCHASES = 10

PROMPT_SECTION = """\
Bookings and orders:
7. Fill `purchases` with the tool calls (the "Tool calls" list) that PLACED
   a booking, reservation, appointment or order for this customer: the
   shop's system accepted it, for example it returned a booking code or a
   confirmed status. Not lookups, availability or price checks,
   cancellations, anything a later tool call cancelled, or a call marked
   [FAILED] or [TIMED OUT]: those placed nothing, whatever the bot told the
   customer afterwards. Each item:
   - `tool_call_index`: the #number of that tool call.
   - `code`: the booking or order code exactly as the tool returned it, or ""
     when there is none.
   - `summary`: what was booked or ordered, in the conversation's language,
     under 100 characters ("Đặt bàn 10 người 19:00 02/12").
   Never add an item for a booking the customer or the bot only talked
   about. When there are no tool calls or none placed anything, return an
   empty list.
   Many shops sell in the chat itself, with no tool. Fill `chat_purchases`
   with each sale a CUSTOMER message ([user] line) closes: they say they
   take it ("ok chị lấy 2 hộp", "chốt đơn em nhé"), send the delivery
   address or details for an order, or say they paid or transferred. Not a
   question, a price check, "để chị suy nghĩ", staff saying the order is
   done, or a sale a tool call placed (that one goes in `purchases`). One
   item per separate order: an order for themselves and one for a friend or
   to another address are two items, and buying again later in the chat is
   a new item on the message that closes it. Several products in one order
   are one item. List every sale the messages shown close, older ones too,
   each time. Fields:
   - `message_index`: the #number of that customer message.
   - `order_no`: 1, or 2, 3 for further separate orders that same message
     closes, in the order the customer gave them.
   - `quote`: the customer's words from it, up to 200 characters.
   - `summary`: what they bought in this order, in the conversation's
     language, under 100 characters ("Serum B5 x2", "Serum B5 x1 gửi bạn ở
     Huế").
   - `product_group`: the exact name from the product groups list, or "".
   - `sure`: true when it is clear what they bought and that they committed
     (they named the product and amount, or said they paid), and nothing
     later in the conversation took it back. The sale then counts as bought
     without staff. false when you read a sale but something is unclear,
     or a tool call for this sale is marked [FAILED] or [TIMED OUT]: staff
     confirm it.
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
        if req.tool_calls[index].status != "success":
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


_FAILED_MARK = {"success": "", "error": "[FAILED] ", "timeout": "[TIMED OUT] "}


def format_tool_calls(req: ClassifyRequest) -> str:
    if not req.tool_calls:
        return "(none)"
    return "\n".join(
        f"#{index} {_FAILED_MARK[call.status]}{call.name} {call.input} -> {call.output}"
        for index, call in enumerate(req.tool_calls)
    )


def check_chat_purchases(
    req: ClassifyRequest,
    chat_purchases: list[ChatPurchase],
    purchases: list[Purchase],
) -> list[ChatPurchaseResult]:
    """Keeps chat purchases that point at a customer message, once per place
    in it, unless a tool call placed the sale right after that message, and
    fills in the product group's id."""
    groups = {_key(g.name): g for g in req.product_groups}
    placed_at = [
        req.tool_calls[p.tool_call_index].ts
        for p in purchases
        if 0 <= p.tool_call_index < len(req.tool_calls)
    ]
    kept: list[ChatPurchaseResult] = []
    seen: set[tuple[int, int]] = set()
    for chat_purchase in chat_purchases:
        index = chat_purchase.message_index
        if not 0 <= index < len(req.recent_messages):
            continue
        message = req.recent_messages[index]
        if message.role != "user":
            continue
        order_no = max(chat_purchase.order_no, 1)
        if (index, order_no) in seen:
            continue
        if _placed_by_a_tool(req, index, placed_at):
            continue
        seen.add((index, order_no))
        group = groups.get(_key(chat_purchase.product_group))
        text = message.text.strip()
        kept.append(
            ChatPurchaseResult(
                message_index=index,
                order_no=order_no,
                quote=(chat_purchase.quote.strip() or text)[:MAX_QUOTE_LEN],
                summary=(chat_purchase.summary.strip() or text)[:MAX_SUMMARY_LEN],
                product_group=group.name if group else "",
                product_group_id=group.id if group else None,
                sure=chat_purchase.sure,
            )
        )
        if len(kept) == MAX_CHAT_PURCHASES:
            break
    return kept


def _placed_by_a_tool(req: ClassifyRequest, index: int, placed_at: list[str]) -> bool:
    # The bot placed the order between this customer message and their next
    # one: that tool call already records the sale. This drops every chat
    # sale from that message on purpose, even when the message also closed a
    # second order in chat. The prompt keeps tool-placed sales out of the
    # list, so that case is rare, and missing one order is safer than
    # counting a sale twice.
    start = _when(req.recent_messages[index].ts)
    later = [
        _when(m.ts)
        for m in req.recent_messages[index + 1 :]
        if m.role == "user"
    ]
    end = later[0] if later else None
    for ts in placed_at:
        at = _when(ts)
        if start is None or at is None:
            return True
        if start <= at and (end is None or at < end):
            return True
    return False


def _when(ts: str) -> datetime | None:
    try:
        parsed = datetime.fromisoformat(ts)
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def _key(name: str) -> str:
    # Vietnamese names may come back decomposed (NFD), in another case or
    # with extra spaces.
    return " ".join(unicodedata.normalize("NFC", name).split()).casefold()
