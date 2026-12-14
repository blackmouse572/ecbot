"""Classifier eval: did the customer buy in this chat? (chat_purchase)

    pnpm --filter ai eval:classifier                    # every case, 3 samples
    pnpm --filter ai eval:classifier -- --only vi_cancelled --samples 1
    pnpm --filter ai eval:classifier -- --suite phone   # the customer's own phone
    PYTHONPATH=<main checkout>/apps/ai/src pnpm --filter ai eval:classifier   # baseline

Calls the real `/customer/classify` handler (prompt, structured output,
checks) on the production classifier model, through OpenRouter. Cases live in
eval/scenarios/classifier/<suite>.yaml. In chat-close each sample reads as
one label: `tool` (a tool call placed it), `clear`, `maybe` or `none`. In
phone it reads as the saved number (digits) or `none`.

Costs OpenRouter credit: it stops starting samples once `--budget` dollars
are spent, by the key's own usage counter.
"""
from __future__ import annotations

import argparse
import asyncio
import os
import sys
from collections import Counter
from pathlib import Path

import httpx
import yaml
from dotenv import load_dotenv

AI_DIR = Path(__file__).resolve().parents[2]
load_dotenv(AI_DIR / ".env")
# eccho_ai reads its settings at import; the eval needs no database or Sentry.
os.environ.setdefault("POSTGRES_URL", "postgresql://eval:eval@localhost:5432/eval_unused")
os.environ["SENTRY_DSN"] = ""

from eccho_ai.core.variables import AppVars  # noqa: E402
from eccho_ai.modules.customer.models import ClassifyRequest  # noqa: E402
from eccho_ai.modules.customer.routers import classify  # noqa: E402

SCENARIOS = AI_DIR / "eval" / "scenarios" / "classifier"
LABELS = ("tool", "clear", "maybe", "none")


def _args(argv: list[str]) -> argparse.Namespace:
    p = argparse.ArgumentParser(prog="eval.classifier", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--suite", choices=("chat-close", "phone"), default="chat-close")
    p.add_argument("--only", help="comma list of case ids")
    p.add_argument("--samples", type=int, default=3)
    p.add_argument("--budget", type=float, default=0.30, help="stop starting samples after this many dollars")
    p.add_argument("--concurrency", type=int, default=6)
    p.add_argument("--model", help="classifier model instead of CLASSIFIER_MODEL, e.g. the fallback")
    return p.parse_args(argv)


def load_cases(suite: str, only: str | None) -> list[dict]:
    cases = yaml.safe_load((SCENARIOS / f"{suite}.yaml").read_text())["cases"]
    for case in cases:
        case["expect"] = str(case["expect"])
        if suite == "chat-close" and case["expect"] not in LABELS:
            raise ValueError(f"{case['id']}: expect must be one of {LABELS}")
    if only:
        wanted = set(only.split(","))
        cases = [c for c in cases if c["id"] in wanted]
    return cases


def request_for(case: dict) -> ClassifyRequest:
    return ClassifyRequest.model_validate(
        {
            "customer_id": "eval-customer",
            "conversation_id": f"eval-{case['id']}",
            "recent_messages": [
                {"role": role, "text": text, "ts": f"2026-12-01T10:{i:02d}:00Z"}
                for i, (role, text) in enumerate(case["messages"])
            ],
            "tool_calls": [
                {"name": name, "input": args, "output": output, "ts": f"2026-12-01T10:{i:02d}:30Z"}
                for i, (name, args, output) in enumerate(case.get("tool_calls") or [])
            ],
        }
    )


def label_of(data, suite: str = "chat-close") -> str:
    if suite == "phone":
        return data.customer_phone.phone if data.customer_phone else "none"
    if data.purchases:
        return "tool"
    sale = getattr(data, "chat_purchase", None)
    return sale.confidence if sale else "none"


def key_usage() -> float:
    res = httpx.get(
        "https://openrouter.ai/api/v1/key",
        headers={"Authorization": f"Bearer {os.environ['OPENROUTER_API_KEY']}"},
        timeout=15,
    )
    res.raise_for_status()
    return float(res.json()["data"]["usage"])


async def main(argv: list[str]) -> int:
    args = _args(argv)
    cases = load_cases(args.suite, args.only)
    if args.model:
        AppVars.CLASSIFIER_MODEL = args.model
    print(f"Classifier model: {AppVars.CLASSIFIER_MODEL}")
    start = key_usage()
    spent = 0.0
    skipped = 0
    sem = asyncio.Semaphore(args.concurrency)
    lock = asyncio.Lock()
    results: dict[str, list[str]] = {c["id"]: [] for c in cases}

    async def run(case: dict) -> None:
        nonlocal spent, skipped
        async with sem:
            async with lock:
                if spent >= args.budget:
                    skipped += 1
                    return
            res = await classify(request_for(case))
            results[case["id"]].append(label_of(res.data, args.suite))
            async with lock:
                spent = key_usage() - start

    await asyncio.gather(*(run(c) for c in cases for _ in range(args.samples)))

    passed = total = 0
    print(f"{'case':32} {'expect':6} got")
    for case in cases:
        got = results[case["id"]]
        ok = sum(g == case["expect"] for g in got)
        passed += ok
        total += len(got)
        mark = "" if ok == len(got) else "  <-- FAIL"
        print(f"{case['id']:32} {case['expect']:6} {dict(Counter(got))}{mark}")
    by_expect: dict[str, list[int]] = {}
    for case in cases:
        got = results[case["id"]]
        key = case["expect"] if args.suite == "chat-close" or case["expect"] == "none" else "phone"
        tally = by_expect.setdefault(key, [0, 0])
        tally[0] += sum(g == case["expect"] for g in got)
        tally[1] += len(got)
    print()
    for label in LABELS if args.suite == "chat-close" else ("phone", "none"):
        if label in by_expect:
            ok, n = by_expect[label]
            print(f"{label:6} {ok}/{n}")
    print(f"\nPassed {passed}/{total} samples ({passed / max(total, 1):.0%}). Spent ${key_usage() - start:.4f}."
          + (f" {skipped} samples skipped: budget reached." if skipped else ""))
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main(sys.argv[1:])))
