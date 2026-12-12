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


# A run of digit groups split by single spaces, dots or dashes
# ("0901 234 567", "0901.234.567").
_NUMBER = re.compile(r"\d+(?:[ .\-]\d+)*")


def check_phone(req: ClassifyRequest, phone: str) -> str:
    """The number with spaces and dots taken out, when a customer message
    has exactly those digits; otherwise ""."""
    raw = phone.strip()
    digits = re.sub(r"\D", "", raw)
    if not MIN_DIGITS <= len(digits) <= MAX_DIGITS:
        return ""
    said = any(
        _typed(digits, message.text or "")
        for message in req.recent_messages
        if message.role == "user"
    )
    if not said:
        return ""
    return ("+" if raw.startswith("+") else "") + digits


def _typed(digits: str, text: str) -> bool:
    # The number must be whole digit groups the customer typed, so a piece of
    # a longer number (an order code) or a number missing its leading 0 is
    # never taken.
    for run in _NUMBER.findall(text):
        groups = re.split(r"[ .\-]", run)
        for start in range(len(groups)):
            joined = ""
            for group in groups[start:]:
                joined += group
                if joined == digits:
                    return True
                if len(joined) >= len(digits):
                    break
    return False
