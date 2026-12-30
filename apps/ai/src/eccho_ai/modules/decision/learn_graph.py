"""The learn workflow: one LangGraph graph, one model per step.

1. read and 2. trim happen in apps/api (it holds the channel tokens).
3. choose   DECISION_MODEL scores the typed questions (business type...).
4. extract  WRITE_MODEL copies the text details, each with a verbatim quote.
5. check    no model: a fact whose quote is not in its line, or comes from a
            customer line, is dropped.
6. escalate WRITE_MODEL again, reasoning on, only for the hard items: low
            confidence, channels that disagree on the business type, or
            several facts that failed the check.
7. write    WRITE_MODEL writes the greeting in the shop's own tone.

Every step reports what it spent, with its model, so apps/api meters each one
at its own price. A failed step keeps what the earlier steps found.
"""

from __future__ import annotations

import logging
import operator
import re
from typing import Annotated, Any, TypedDict

from langchain_core.callbacks import get_usage_metadata_callback
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field, create_model

from eccho_ai.core.ai_providers import ai_providers
from eccho_ai.core.sentry import report_model_failure
from eccho_ai.core.variables import AppVars
from eccho_ai.llm.providers.chat_model import build_chat_model
from eccho_ai.llm.usage import sum_usage
from eccho_ai.modules.decision.decisions import (
    answers_from_decisions,
    build_request,
    request_decisions,
    usage_from_decisions,
)
from eccho_ai.modules.decision.learn_constants import (
    CHOOSE_STATE_MAX,
    ESCALATE_CONFIDENCE,
    ESCALATE_FAILED_FACTS,
    ESCALATE_REASONING_EFFORT,
    ESCALATE_SYSTEM_PROMPT,
    EXTRACT_SYSTEM_PROMPT,
    GREETING_MAX_TOKENS,
    GREETING_SYSTEM_PROMPT,
    GREETING_TEXT_MAX,
    SAMPLE_MAX,
)
from eccho_ai.modules.decision.learn_models import (
    LearnedFact,
    LearnMessage,
    LearnRequest,
    LearnResult,
    LearnUsage,
)
from eccho_ai.modules.decision.models import DecisionQuestion
from eccho_ai.modules.decision.routers import (
    _as_dict,
    _decide_with_chat_model,
    _format_questions,
    _question_model,
)

logger = logging.getLogger("uvicorn.info")

ROLE_LABEL = {"profile": "Profile", "shop": "Shop", "customer": "Customer"}
# Choice ids for "which business is channel X" questions apps/api adds when
# more than one channel is picked.
CHANNEL_BUSINESS_PREFIX = "business_type__"


class LearnState(TypedDict, total=False):
    request: LearnRequest
    answers: dict[str, dict[str, Any]]
    facts: dict[str, LearnedFact]
    failed_facts: list[str]
    greeting: str
    escalated: list[str]
    # Set by the step whose model call threw, so the stream says "failed".
    failed: bool
    # Each step adds only what it spent; the reducer keeps the whole list.
    usage: Annotated[list[LearnUsage], operator.add]


# ----- sample text -----


def format_sample(
    req: LearnRequest, roles: set[str] | None = None, limit: int = SAMPLE_MAX
) -> str:
    """The sources as numbered lines, grouped by channel and chat, cut at `limit`."""
    out: list[str] = []
    size = 0
    for source in req.sources:
        header = f"## Channel: {source.name} ({source.platform}, id {source.id})"
        out.append(header)
        size += len(header) + 1
        chat: int | None = None
        for m in source.messages:
            if roles is not None and m.role not in roles:
                continue
            if m.chat is not None and m.chat != chat:
                chat = m.chat
                out.append(f"--- chat {chat}")
            line = f"[{m.id}] {ROLE_LABEL[m.role]}: {m.text}"
            if size + len(line) + 1 > limit:
                return "\n".join(out)
            out.append(line)
            size += len(line) + 1
    return "\n".join(out)


def _messages_by_id(req: LearnRequest) -> dict[str, LearnMessage]:
    return {m.id: m for s in req.sources for m in s.messages}


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().casefold()


def quote_holds(fact: LearnedFact, lines: dict[str, LearnMessage]) -> bool:
    """The quote is copied from a profile or shop line, word for word."""
    line = lines.get(fact.message_id)
    if line is None or line.role == "customer":
        return False
    quote = _norm(fact.quote)
    return bool(quote) and bool(fact.value.strip()) and quote in _norm(line.text)


# ----- structured outputs -----


def _fact_model(fields: dict[str, str]) -> type[BaseModel]:
    schema: dict[str, Any] = {}
    for index in range(len(fields)):
        schema[f"f{index}"] = (str, Field(default=""))
        schema[f"f{index}_quote"] = (str, Field(default=""))
        schema[f"f{index}_line"] = (str, Field(default=""))
    return create_model("LearnedFields", **schema)


def _format_fields(fields: dict[str, str]) -> str:
    return "\n".join(
        f"- f{index} ({fid}; f{index}_quote, f{index}_line): {text}"
        for index, (fid, text) in enumerate(fields.items())
    )


def _facts_from(
    result: dict[str, Any], fields: dict[str, str], escalated: bool = False
) -> dict[str, LearnedFact]:
    facts: dict[str, LearnedFact] = {}
    for index, fid in enumerate(fields):
        value = result.get(f"f{index}")
        if not isinstance(value, str) or not value.strip():
            continue
        facts[fid] = LearnedFact(
            value=value.strip(),
            quote=str(result.get(f"f{index}_quote") or "").strip(),
            message_id=str(result.get(f"f{index}_line") or "").strip(),
            escalated=escalated,
        )
    return facts


def _choice_answers(
    result: dict[str, Any], questions: dict[str, DecisionQuestion]
) -> dict[str, dict[str, Any]]:
    raw: dict[str, dict[str, Any]] = {}
    for index, (qid, question) in enumerate(questions.items()):
        if question.type == "choice":
            raw[qid] = {
                "choice": result.get(f"q{index}"),
                "confidence": result.get(f"q{index}_confidence"),
            }
        else:
            raw[qid] = {"noul": result.get(f"q{index}")}
    # Same checks as a Decisions API answer: a made-up option is dropped.
    return answers_from_decisions({"answers": raw}, questions)


def _usage_entry(step: str, model: str, by_model: dict[str, Any]) -> list[LearnUsage]:
    usage = sum_usage(by_model)
    return [LearnUsage(step=step, model=model, usage=usage)] if usage else []


# ----- steps -----


async def choose(state: LearnState) -> LearnState:
    req = state["request"]
    typed = {qid: q for qid, q in req.questions.items() if q.type != "text"}
    if not typed:
        return {"answers": {}}
    text = format_sample(req, roles={"profile", "shop"}, limit=CHOOSE_STATE_MAX)
    key, _ = ai_providers.openrouter_route(AppVars.DECISION_MODEL)
    if not key:
        # No OpenRouter: its Decisions API is OpenRouter's only.
        with get_usage_metadata_callback() as cb:
            try:
                answers = answers_from_decisions(
                    await _decide_with_chat_model(text, typed), typed
                )
            except Exception as exc:  # noqa: BLE001 - later steps still run
                logger.warning("decision.learn choose fallback failed err=%s", exc)
                report_model_failure(exc, AppVars.EXTRACT_MODEL)
                return {
                    "answers": {},
                    "failed": True,
                    "usage": _usage_entry(
                        "choose", AppVars.EXTRACT_MODEL, cb.usage_metadata
                    ),
                }
        return {
            "answers": answers,
            "usage": _usage_entry("choose", AppVars.EXTRACT_MODEL, cb.usage_metadata),
        }
    try:
        response = await request_decisions(
            build_request(AppVars.DECISION_MODEL, text, typed)
        )
    except Exception as exc:  # noqa: BLE001 - later steps still run
        logger.warning("decision.learn choose failed err=%s", exc)
        report_model_failure(exc, AppVars.DECISION_MODEL)
        return {"answers": {}, "failed": True}
    usage = usage_from_decisions(response)
    return {
        "answers": answers_from_decisions(response, typed),
        "usage": [LearnUsage(step="choose", model=AppVars.DECISION_MODEL, usage=usage)]
        if usage
        else [],
    }


async def extract(state: LearnState) -> LearnState:
    req = state["request"]
    if not req.fields:
        return {"facts": {}}
    with get_usage_metadata_callback() as cb:
        try:
            llm = build_chat_model(model_text_name=AppVars.WRITE_MODEL, temperature=0.0)
            structured = llm.with_structured_output(_fact_model(req.fields))
            result = _as_dict(
                await structured.ainvoke(
                    [
                        {"role": "system", "content": EXTRACT_SYSTEM_PROMPT},
                        {
                            "role": "user",
                            "content": f"Lines:\n{format_sample(req)}\n\nFields:\n{_format_fields(req.fields)}",
                        },
                    ]
                )
            )
            facts = _facts_from(result, req.fields)
        except Exception as exc:  # noqa: BLE001 - the owner fills the fields
            logger.warning("decision.learn extract failed err=%s", exc)
            report_model_failure(exc, AppVars.WRITE_MODEL)
            return {
                "facts": {},
                "failed": True,
                "usage": _usage_entry(
                    "extract", AppVars.WRITE_MODEL, cb.usage_metadata
                ),
            }
    return {
        "facts": facts,
        "usage": _usage_entry("extract", AppVars.WRITE_MODEL, cb.usage_metadata),
    }


async def check(state: LearnState) -> LearnState:
    lines = _messages_by_id(state["request"])
    kept: dict[str, LearnedFact] = {}
    failed: list[str] = []
    for fid, fact in (state.get("facts") or {}).items():
        if quote_holds(fact, lines):
            kept[fid] = fact
        else:
            failed.append(fid)
    return {"facts": kept, "failed_facts": failed}


def hard_items(state: LearnState) -> tuple[dict[str, DecisionQuestion], dict[str, str]]:
    """The questions and fields the strong pass should look at again."""
    req = state["request"]
    answers = state.get("answers") or {}
    questions: dict[str, DecisionQuestion] = {}
    for qid, question in req.questions.items():
        if question.type != "choice":
            continue
        answer = answers.get(qid)
        if answer is None or float(answer.get("confidence") or 0) < ESCALATE_CONFIDENCE:
            questions[qid] = question
    channel_types = {
        a.get("choice")
        for qid, a in answers.items()
        if qid.startswith(CHANNEL_BUSINESS_PREFIX)
    }
    if len(channel_types) > 1:
        for qid, question in req.questions.items():
            if qid.startswith(CHANNEL_BUSINESS_PREFIX) or qid == "business_type":
                questions[qid] = question
    failed = state.get("failed_facts") or []
    fields = (
        {fid: req.fields[fid] for fid in failed if fid in req.fields}
        if len(failed) >= ESCALATE_FAILED_FACTS
        else {}
    )
    return questions, fields


def _escalate_model(
    questions: dict[str, DecisionQuestion], fields: dict[str, str]
) -> type[BaseModel]:
    q = _question_model(questions).model_fields if questions else {}
    f = _fact_model(fields).model_fields if fields else {}
    schema = {name: (info.annotation, info) for name, info in {**q, **f}.items()}
    return create_model("Escalated", **schema)


async def escalate(state: LearnState) -> LearnState:
    req = state["request"]
    questions, fields = hard_items(state)
    if not questions and not fields:
        return {"escalated": []}
    parts = []
    if questions:
        parts.append(f"Questions:\n{_format_questions(questions)}")
    if fields:
        parts.append(f"Fields:\n{_format_fields(fields)}")
    answers = dict(state.get("answers") or {})
    facts = dict(state.get("facts") or {})
    with get_usage_metadata_callback() as cb:
        try:
            llm = build_chat_model(
                model_text_name=AppVars.WRITE_MODEL,
                temperature=0.0,
                reasoning_effort=ESCALATE_REASONING_EFFORT,
            )
            structured = llm.with_structured_output(_escalate_model(questions, fields))
            result = _as_dict(
                await structured.ainvoke(
                    [
                        {"role": "system", "content": ESCALATE_SYSTEM_PROMPT},
                        {
                            "role": "user",
                            "content": f"Lines:\n{format_sample(req)}\n\n"
                            + "\n\n".join(parts),
                        },
                    ]
                )
            )
            answers.update(_choice_answers(result, questions))
            lines = _messages_by_id(req)
            for fid, fact in _facts_from(result, fields, escalated=True).items():
                if quote_holds(fact, lines):
                    facts[fid] = fact
        except Exception as exc:  # noqa: BLE001 - the first pass's answers stay
            logger.warning("decision.learn escalate failed err=%s", exc)
            report_model_failure(exc, AppVars.WRITE_MODEL)
            # Nothing was looked at again: keep the first pass as it was.
            return {
                "escalated": [],
                "failed": True,
                "usage": _usage_entry(
                    "escalate", AppVars.WRITE_MODEL, cb.usage_metadata
                ),
            }
    return {
        "answers": answers,
        "facts": facts,
        "escalated": [*questions, *fields],
        "usage": _usage_entry("escalate", AppVars.WRITE_MODEL, cb.usage_metadata),
    }


async def write(state: LearnState) -> LearnState:
    req = state["request"]
    if not req.greeting:
        return {"greeting": ""}
    shop_lines = format_sample(req, roles={"shop"}, limit=CHOOSE_STATE_MAX)
    with get_usage_metadata_callback() as cb:
        try:
            llm = build_chat_model(
                model_text_name=AppVars.WRITE_MODEL,
                temperature=0.7,
                max_tokens=GREETING_MAX_TOKENS,
                reasoning_effort=AppVars.WRITE_REASONING_EFFORT or None,
            )
            reply = await llm.ainvoke(
                [
                    {"role": "system", "content": GREETING_SYSTEM_PROMPT},
                    {
                        "role": "user",
                        "content": f"What it should do:\n{req.greeting}\n\nThe shop's replies:\n{shop_lines}",
                    },
                ]
            )
            greeting = str(reply.content).strip().strip('"').strip()[:GREETING_TEXT_MAX]
        except Exception as exc:  # noqa: BLE001 - the owner writes it
            logger.warning("decision.learn write failed err=%s", exc)
            report_model_failure(exc, AppVars.WRITE_MODEL)
            return {
                "greeting": "",
                "failed": True,
                "usage": _usage_entry("write", AppVars.WRITE_MODEL, cb.usage_metadata),
            }
    return {
        "greeting": greeting,
        "usage": _usage_entry("write", AppVars.WRITE_MODEL, cb.usage_metadata),
    }


def build_graph():
    graph = StateGraph(LearnState)
    graph.add_node("choose", choose)
    graph.add_node("extract", extract)
    graph.add_node("check", check)
    graph.add_node("escalate", escalate)
    graph.add_node("write", write)
    graph.add_edge(START, "choose")
    graph.add_edge("choose", "extract")
    graph.add_edge("extract", "check")
    graph.add_edge("check", "escalate")
    graph.add_edge("escalate", "write")
    graph.add_edge("write", END)
    return graph.compile()


def result_of(state: LearnState) -> LearnResult:
    return LearnResult(
        answers=state.get("answers") or {},
        facts=state.get("facts") or {},
        greeting=state.get("greeting") or "",
        escalated=state.get("escalated") or [],
    )
