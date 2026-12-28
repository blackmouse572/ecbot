"""Prompts and limits for the decision endpoints (system-one, extract, write)."""

# /decision/extract copies stated details out of a state; decisions models
# cannot write text, so this is the only chat-model prompt here.
EXTRACT_SYSTEM_PROMPT = """\
You copy details out of a piece of state. For each field, copy what the state
says in its own words and language, or give an empty string when the state does
not say. Judge only from the state. Do not explain.
"""

# For an install without OpenRouter: its Decisions API is OpenRouter's only,
# so the extract model answers the same typed questions as structured output.
DECIDE_SYSTEM_PROMPT = """\
You answer questions about a piece of state. For a choice question, give the
id of the option that fits best and how sure you are, from 0 to 1. For a
likelihood question, give the probability from 0 to 1 that the answer is yes.
Judge only from the state. Do not explain.
"""

# Matches the profile's longest text field (PROFILE_LIMITS.longText).
TEXT_ANSWER_MAX = 1000

WRITE_SYSTEM_PROMPT = """\
You write for a shop: a message to its customers or a post for its social media
pages, following the instructions exactly. Reply with exactly what the
instructions ask for: no quotes around it, no notes, no title, no list of
options.
"""

# A draft is sampled, so asking again gives another wording.
WRITE_TEMPERATURE = 0.9
# Room for a week of post suggestions as JSON or a full Facebook post (5,000
# characters). About 2.2 Vietnamese characters a token, so the text cap sits
# just above what the token cap can produce.
WRITE_MAX_TOKENS = 4000
WRITE_TEXT_MAX = 10000
# The shop's material for a week of suggestions: knowledge, offers and up to 60
# customer messages, each cut by apps/api, about 28,000 characters at most.
WRITE_STATE_MAX = 32000
