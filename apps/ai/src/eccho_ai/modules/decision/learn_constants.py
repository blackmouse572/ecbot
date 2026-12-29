"""Prompts and limits for `/decision/learn`."""

LEARN_SOURCES_MAX = 10
LEARN_MESSAGES_MAX = 2000
LEARN_MESSAGE_MAX = 2000

# The Decisions API gets the profile lines and the shop's replies only, cut to
# this many characters: choosing and scoring needs the shop's voice, not every
# customer question.
CHOOSE_STATE_MAX = 8000
# The extract and strong passes read the whole trimmed sample.
SAMPLE_MAX = 60000

# Answers under this confidence go to the strong pass (step 6).
ESCALATE_CONFIDENCE = 0.6
# So do all facts when at least this many failed the quote check.
ESCALATE_FAILED_FACTS = 2
# The strong pass is the write model with reasoning on.
ESCALATE_REASONING_EFFORT = "medium"

STEPS = ("choose", "extract", "check", "escalate", "write")

EXTRACT_SYSTEM_PROMPT = """\
You read a shop's own channel: its profile lines and its chats with customers.
Each line starts with an id in brackets and who wrote it (Profile, Shop or
Customer). For each field, give the detail the shop states, in the shop's own
words and language, the id of the line it comes from, and a quote: words
copied exactly from that line. Use only Profile and Shop lines, never what a
customer says. When the shop never states the detail, leave all three empty.
Do not explain.
"""

ESCALATE_SYSTEM_PROMPT = """\
You check what a first reader learned about a shop from its channel. Read
every line carefully. Each line starts with an id in brackets and who wrote it
(Profile, Shop or Customer). Answer only the questions and fields you are
given. For a choice question, give the id of the option that fits best and how
sure you are, from 0 to 1. For a likelihood question, give the probability
from 0 to 1 that the answer is yes. For a field, give the detail the shop
states, the id of its line, and a quote copied exactly from that line, using
only Profile and Shop lines; leave all three empty when the shop never states
it. Do not explain.
"""

GREETING_SYSTEM_PROMPT = """\
You write the first message a shop's chat assistant sends a new customer.
Write it the way the shop writes in its own replies below: the same language,
the same way of addressing customers, the same tone and emoji habits. One or
two short sentences. Reply with the message only.
"""

GREETING_MAX_TOKENS = 300
GREETING_TEXT_MAX = 500
