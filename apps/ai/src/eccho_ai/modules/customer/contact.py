"""The phone number a customer typed in the chat, from the classifier.

apps/api saves it on a customer who has no phone yet, so the shop can reach
them later. It must be in one of the customer's own messages: a number the
bot or staff wrote, or one the model made up, never counts.
"""

import re

from eccho_ai.modules.customer.models import ClassifyRequest

MIN_DIGITS = 9
MAX_DIGITS = 15

PROMPT_SECTION = """\
Phone number:
9. Fill `phone` with the phone number the CUSTOMER typed in a [user] line,
   as they wrote it ("0901 234 567", "+84 901 234 567"). Never a number from
   a [bot], [operator] or [system] line, an order code or a price. When the
   customer gave none, or gave more than one and it is unclear which is
   theirs, leave it "".
"""


def check_phone(req: ClassifyRequest, phone: str) -> str:
    """The number with spaces and dots taken out, when a customer message
    has those digits; otherwise ""."""
    raw = phone.strip()
    digits = re.sub(r"\D", "", raw)
    if not MIN_DIGITS <= len(digits) <= MAX_DIGITS:
        return ""
    said = any(
        digits in re.sub(r"\D", "", message.text or "")
        for message in req.recent_messages
        if message.role == "user"
    )
    if not said:
        return ""
    return ("+" if raw.startswith("+") else "") + digits
