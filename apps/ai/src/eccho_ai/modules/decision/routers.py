"""System One-shaped decisions, plus the text extraction they cannot do.

`system-one` always calls OpenRouter's Decisions API with `DECISION_MODEL`, so
any decisions model (Jev, Gemini Decision, Liquid, ...) works by configuration
alone. Decisions models answer typed primitives only, so `text` fields live on
`/decision/extract`, which asks a chat model.
"""
import logging
from typing import Any

from fastapi import APIRouter, Depends
from httpx import HTTPStatusError
from langchain_core.callbacks import get_usage_metadata_callback
from pydantic import BaseModel, Field, create_model

from eccho_ai.core.ai_providers import ai_providers
from eccho_ai.core.security import require_internal_token
from eccho_ai.core.sentry import report_ai_fallback, report_model_failure
from eccho_ai.core.variables import AppVars
from eccho_ai.llm.providers.chat_model import build_chat_model
from eccho_ai.llm.usage import sum_usage
from eccho_ai.models.app_models import AppResponse
from eccho_ai.modules.decision.constants import (
    DECIDE_SYSTEM_PROMPT,
    EXTRACT_SYSTEM_PROMPT,
    TEXT_ANSWER_MAX,
    WRITE_MAX_TOKENS,
    WRITE_SYSTEM_PROMPT,
    WRITE_TEMPERATURE,
    WRITE_TEXT_MAX,
)
from eccho_ai.modules.decision.decisions import (
    answers_from_decisions,
    build_request,
    request_decisions,
    usage_from_decisions,
)
from eccho_ai.modules.decision.models import (
    DecisionQuestion,
    DecisionRequest,
    DecisionResponse,
    ExtractRequest,
    ExtractResponse,
    WriteRequest,
    WriteResponse,
)

logger = logging.getLogger("uvicorn.info")
router = APIRouter(
    prefix="/decision", tags=["Decision"], dependencies=[Depends(require_internal_token)]
)


def _field_model(fields: dict[str, str]) -> type[BaseModel]:
    # Field names are positional (q0, q1, ...), never the field id itself: an
    # id can be anything the caller likes, including a pydantic reserved name
    # like "model_config", which would break `create_model` if used directly.
    schema: dict[str, Any] = {}
    for index in range(len(fields)):
        # Optional: a field the state never gives must not void the others.
        schema[f"q{index}"] = (str, Field(default="", max_length=TEXT_ANSWER_MAX))
    return create_model("ExtractedFields", **schema)


def _format_fields(fields: dict[str, str]) -> str:
    return "\n".join(
        f"- q{index} ({fid}, empty if not stated): {instructions}"
        for index, (fid, instructions) in enumerate(fields.items())
    )


def _as_dict(value: Any) -> dict[str, Any]:
    return value.model_dump() if isinstance(value, BaseModel) else dict(value)


def _question_model(questions: dict[str, DecisionQuestion]) -> type[BaseModel]:
    """Structured output for typed questions, named q0, q1, ... like
    `_field_model`. Every field is optional: one unanswered question must
    not void the others."""
    schema: dict[str, Any] = {}
    for index, question in enumerate(questions.values()):
        name = f"q{index}"
        if question.type == "choice":
            schema[name] = (str | None, None)
            schema[f"{name}_confidence"] = (float | None, Field(default=None, ge=0, le=1))
        else:
            schema[name] = (float | None, Field(default=None, ge=0, le=1))
    return create_model("Decisions", **schema)


def _format_questions(questions: dict[str, DecisionQuestion]) -> str:
    lines: list[str] = []
    for index, question in enumerate(questions.values()):
        if question.type == "choice":
            lines.append(f"- q{index} (choice): {question.instructions}")
            lines.extend(f"    {cid}: {text}" for cid, text in (question.criteria or {}).items())
        else:
            lines.append(f"- q{index} (likelihood): {question.instructions}")
    return "\n".join(lines)


async def _decide_with_chat_model(
    state: str, questions: dict[str, DecisionQuestion]
) -> dict[str, Any]:
    """The extract model answers in the Decisions response shape, so
    `answers_from_decisions` checks it the same way (an option id it made
    up is dropped)."""
    llm = build_chat_model(model_text_name=AppVars.EXTRACT_MODEL, temperature=0.0)
    structured = llm.with_structured_output(_question_model(questions))
    result = _as_dict(
        await structured.ainvoke(
            [
                {"role": "system", "content": DECIDE_SYSTEM_PROMPT},
                {"role": "user", "content": f"State:\n{state}\n\nQuestions:\n{_format_questions(questions)}"},
            ]
        )
    )
    answers: dict[str, dict[str, Any]] = {}
    for index, (qid, question) in enumerate(questions.items()):
        if question.type == "choice":
            answers[qid] = {
                "type": "choice",
                "choice": result.get(f"q{index}"),
                "confidence": result.get(f"q{index}_confidence"),
            }
        else:
            answers[qid] = {"type": "noul", "noul": result.get(f"q{index}")}
    return {"answers": answers}


@router.post("/system-one", response_model=AppResponse[DecisionResponse])
async def system_one(req: DecisionRequest) -> AppResponse[DecisionResponse]:
    if not req.questions:
        return AppResponse(data=DecisionResponse())

    # Old apps/api builds may still send `text__*` questions. There is no
    # Decisions primitive for them, so they are accepted and dropped here for
    # one release instead of failing the whole suggestion.
    typed = {qid: q for qid, q in req.questions.items() if q.type != "text"}
    if not typed:
        return AppResponse(data=DecisionResponse(model=AppVars.DECISION_MODEL))

    key, _ = ai_providers.openrouter_route(AppVars.DECISION_MODEL)
    if not key:
        report_ai_fallback("decisions", "no_openrouter")
        with get_usage_metadata_callback() as usage_cb:
            try:
                answers = answers_from_decisions(await _decide_with_chat_model(req.state, typed), typed)
            except Exception as exc:  # noqa: BLE001 - the builder must work without suggestions
                logger.warning("decision.system_one fallback failed err=%s", exc)
                report_model_failure(exc, AppVars.EXTRACT_MODEL)
                answers = {}
        return AppResponse(
            data=DecisionResponse(
                answers=answers, usage=sum_usage(usage_cb.usage_metadata), model=AppVars.EXTRACT_MODEL
            )
        )

    # `DECISION_MODEL` must be a decisions model: they all use the native
    # endpoint, and none accept chat/completions. Any failure (request,
    # provider, answer assembly) degrades to empty answers with HTTP 200
    # rather than bubbling up as a 400/500 through main.py's global handlers:
    # the builder must work without suggestions.
    try:
        response = await request_decisions(
            build_request(AppVars.DECISION_MODEL, req.state, typed)
        )
        answers = answers_from_decisions(response, typed)
        usage = usage_from_decisions(response)
    except HTTPStatusError as exc:
        # The body names the rejected question shape or model; `%s` on the
        # exception alone only prints the status line and URL.
        logger.warning(
            "decision.system_one failed status=%s body=%s",
            exc.response.status_code,
            exc.response.text,
        )
        answers, usage = {}, None
    except Exception as exc:  # noqa: BLE001 - the builder must work without suggestions
        logger.warning("decision.system_one failed err=%s", exc)
        answers, usage = {}, None

    return AppResponse(
        data=DecisionResponse(answers=answers, usage=usage, model=AppVars.DECISION_MODEL)
    )


@router.post("/extract", response_model=AppResponse[ExtractResponse])
async def extract(req: ExtractRequest) -> AppResponse[ExtractResponse]:
    """Copies stated details out of a state with EXTRACT_MODEL (a chat model).

    Decisions models answer typed primitives only, so text answers cannot come
    from `system-one`; this is the separate chat call for them (#623).
    """
    failed = False
    with get_usage_metadata_callback() as usage_cb:
        try:
            llm = build_chat_model(model_text_name=AppVars.EXTRACT_MODEL, temperature=0.0)
            structured = llm.with_structured_output(_field_model(req.fields))
            result = _as_dict(
                await structured.ainvoke(
                    [
                        {"role": "system", "content": EXTRACT_SYSTEM_PROMPT},
                        {"role": "user", "content": f"State:\n{req.state}\n\nFields:\n{_format_fields(req.fields)}"},
                    ]
                )
            )
            answers: dict[str, str] = {}
            for index, field_id in enumerate(req.fields):
                value = result.get(f"q{index}")
                if isinstance(value, str):
                    answers[field_id] = value
        except Exception as exc:  # noqa: BLE001 - the caller can prefill by hand
            logger.warning("decision.extract failed err=%s", exc)
            report_model_failure(exc, AppVars.EXTRACT_MODEL)
            answers = {}
            failed = True

    return AppResponse(
        data=ExtractResponse(
            answers=answers,
            usage=sum_usage(usage_cb.usage_metadata),
            model=AppVars.EXTRACT_MODEL,
            failed=failed,
        )
    )


@router.post("/write", response_model=AppResponse[WriteResponse])
async def write(req: WriteRequest) -> AppResponse[WriteResponse]:
    """Drafts a short shop message (#506: a marketing offer) with WRITE_MODEL."""
    # As with system-one, a failure answers 200 with an empty text: the shop
    # can still write the message itself. Usage is reported either way.
    with get_usage_metadata_callback() as usage_cb:
        try:
            llm = build_chat_model(
                model_text_name=AppVars.WRITE_MODEL,
                temperature=WRITE_TEMPERATURE,
                max_tokens=WRITE_MAX_TOKENS,
                reasoning_effort=AppVars.WRITE_REASONING_EFFORT or None,
            )
            reply = await llm.ainvoke(
                [
                    {"role": "system", "content": WRITE_SYSTEM_PROMPT},
                    {"role": "user", "content": f"Instructions:\n{req.instructions}\n\nState:\n{req.state}"},
                ]
            )
            text = str(reply.content).strip().strip('"').strip()[:WRITE_TEXT_MAX]
            if (getattr(reply, "response_metadata", None) or {}).get("finish_reason") == "length":
                logger.warning("decision.write cut off at %s tokens, chars=%d", WRITE_MAX_TOKENS, len(text))
        except Exception as exc:  # noqa: BLE001 - the shop can write it by hand
            logger.warning("decision.write failed err=%s", exc)
            text = ""

    return AppResponse(
        data=WriteResponse(text=text, usage=sum_usage(usage_cb.usage_metadata), model=AppVars.WRITE_MODEL)
    )
