"""Questions the bot could not answer, from the customer classifier.

apps/api lists them on the dashboard ("Thiếu kiến thức") so the owner can add
the answer to the agent's knowledge.
"""

import unicodedata

from eccho_ai.modules.customer.models import ClassifyRequest, UnansweredQuestion

MAX_QUESTION_LEN = 200
MAX_QUESTIONS = 5

PROMPT_SECTION = """\
Unanswered questions:
9. Fill `unanswered_questions` with questions the CUSTOMER ([user] lines)
   asked about the shop, its products or its policies that the bot did not
   answer itself: it said it had no information or did not know, sent an
   apology or fallback line, handed the chat to staff, or staff ([operator])
   answered instead. Only questions a written answer would cover for every
   customer ("shop có giao ra Phú Quốc không", "có xuất hóa đơn VAT không").
   Not questions about this customer's own order or account, greetings, or
   questions the bot answered. Each item:
   - `message_index`: the #number of the customer message.
   - `question`: the question as one short standalone sentence in the
     conversation's language, without the customer's name or details.
   At most 5. When there are none, return an empty list.
"""


def check_questions(
    req: ClassifyRequest, questions: list[UnansweredQuestion]
) -> list[UnansweredQuestion]:
    """Keeps questions that point at a customer message, once each."""
    kept: list[UnansweredQuestion] = []
    seen: set[str] = set()
    for item in questions:
        index = item.message_index
        if not 0 <= index < len(req.recent_messages):
            continue
        if req.recent_messages[index].role != "user":
            continue
        question = " ".join(item.question.split())[:MAX_QUESTION_LEN]
        key = unicodedata.normalize("NFC", question).casefold()
        if not question or key in seen:
            continue
        seen.add(key)
        kept.append(UnansweredQuestion(message_index=index, question=question))
        if len(kept) == MAX_QUESTIONS:
            break
    return kept
