"""The customer's own phone number, read from the chat by the classifier.

Customers often type their number to staff, who then call them. apps/api
saves it on the customer when they have none yet.
"""

import re

from eccho_ai.modules.customer.models import ClassifyRequest, CustomerPhone

PROMPT_SECTION = """\
Phone number:
11. Set `customer_phone` when the customer typed THEIR OWN phone number in a
   [user] message, so the shop can reach them: `phone` as written (digits,
   spaces, dots, a leading +) and the #number as `message_index`. Leave it
   null for the shop's number, a number the customer only repeats back or
   asks about ("số zalo là số này hả?"), or a number of someone else
   ("số của con tôi"). When they gave more than one, take the latest.
"""

_NON_DIGITS = re.compile(r"\D")
MIN_DIGITS = 8
MAX_DIGITS = 15


def _digits(text: str) -> str:
    return _NON_DIGITS.sub("", text)


def check_customer_phone(
    req: ClassifyRequest, phone: CustomerPhone | None
) -> CustomerPhone | None:
    """Keeps the number, as plain digits with a leading + kept, only when the
    cited customer message really contains it."""
    if phone is None:
        return None
    index = phone.message_index
    if not 0 <= index < len(req.recent_messages):
        return None
    message = req.recent_messages[index]
    if message.role != "user":
        return None
    digits = _digits(phone.phone)
    if not MIN_DIGITS <= len(digits) <= MAX_DIGITS:
        return None
    if digits not in _digits(message.text):
        return None
    plus = "+" if phone.phone.strip().startswith("+") else ""
    return CustomerPhone(message_index=index, phone=plus + digits)
