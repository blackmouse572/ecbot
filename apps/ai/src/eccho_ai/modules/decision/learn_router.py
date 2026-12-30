"""`POST /decision/learn`: the learn workflow as an NDJSON stream.

apps/api's learn-run worker calls it and reads one event per line: each step
as it starts and ends, what each step spent (with its model), then the
result. The owner never waits on this call: it runs in a queue job, and the
app polls the run's saved step.
"""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from eccho_ai.core.security import require_internal_token
from eccho_ai.modules.decision.learn_constants import STEPS
from eccho_ai.modules.decision.learn_graph import build_graph, result_of
from eccho_ai.modules.decision.learn_models import LearnEvent, LearnRequest

logger = logging.getLogger("uvicorn.info")
router = APIRouter(
    prefix="/decision",
    tags=["Decision"],
    dependencies=[Depends(require_internal_token)],
)


def _line(event: LearnEvent) -> str:
    return event.model_dump_json(exclude_none=True) + "\n"


def _status(step: str, update: dict) -> str:
    if update.get("failed"):
        return "failed"
    return "skipped" if _skipped(step, update) else "done"


def _skipped(step: str, update: dict) -> bool:
    if step == "escalate":
        return not update.get("escalated")
    if step == "write":
        return not update.get("usage") and not update.get("greeting")
    return False


async def learn_events(req: LearnRequest) -> AsyncIterator[str]:
    graph = build_graph()
    state: dict = {}
    yield _line(LearnEvent(type="step", step=STEPS[0], status="running"))
    try:
        async for mode, chunk in graph.astream(
            {"request": req, "usage": []}, stream_mode=["updates", "values"]
        ):
            if mode == "values":
                state = chunk
                continue
            for step, update in chunk.items():
                update = update or {}
                for usage in update.get("usage") or []:
                    yield _line(LearnEvent(type="usage", step=step, usage=usage))
                yield _line(
                    LearnEvent(type="step", step=step, status=_status(step, update))
                )
                index = STEPS.index(step)
                if index + 1 < len(STEPS):
                    yield _line(
                        LearnEvent(type="step", step=STEPS[index + 1], status="running")
                    )
    except Exception as exc:  # noqa: BLE001 - every step already catches its own model errors
        logger.warning("decision.learn failed err=%s", exc)
        yield _line(LearnEvent(type="error"))
        return
    yield _line(LearnEvent(type="result", result=result_of(state)))


@router.post("/learn")
async def learn(req: LearnRequest) -> StreamingResponse:
    return StreamingResponse(learn_events(req), media_type="application/x-ndjson")
