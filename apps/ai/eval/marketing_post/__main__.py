"""Marketing post eval: Gợi ý (weekly suggestions) and Soạn bài (channel versions).

    pnpm --filter ai eval:post                          # every case, 3 samples, rule checks
    pnpm --filter ai eval:post -- --only may_suggest_week --samples 1
    pnpm --filter ai eval:post -- --judge               # add GEval checks (grounded, hook)
    pnpm --filter ai eval:post -- --dry-run             # show the prompts, spend nothing

What runs is production code. The prompts come from apps/api's own builders
(suggestPrompt, marketingPostVariantPrompt) and suggestions are read back with
its parseSuggestions, through prompts.cjs. The text is written by apps/ai's real
`/decision/write` handler: WRITE_MODEL, its temperature, token cap and system
prompt. To compare with main, run the same command from a main checkout.

Cases live in eval/scenarios/marketing-post/cases.yaml. Costs OpenRouter credit: it
stops starting samples once `--budget` dollars are spent (key usage counter).
"""

from __future__ import annotations

import argparse
import asyncio
import difflib
import json
import os
import re
import subprocess
import sys
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx
import yaml
from dotenv import load_dotenv

AI_DIR = Path(__file__).resolve().parents[2]
API_DIR = AI_DIR.parent / "api"
load_dotenv(AI_DIR / ".env")
# eccho_ai reads its settings at import; the eval needs no database or Sentry.
os.environ.setdefault(
    "POSTGRES_URL", "postgresql://eval:eval@localhost:5432/eval_unused"
)
os.environ["SENTRY_DSN"] = ""

from pydantic import ValidationError

from eccho_ai.core.variables import AppVars
from eccho_ai.modules.decision.constants import WRITE_MAX_TOKENS
from eccho_ai.modules.decision.models import WriteRequest
from eccho_ai.modules.decision.routers import write

SCENARIOS = AI_DIR / "eval" / "scenarios" / "marketing-post" / "cases.yaml"
PROMPTS_JS = Path(__file__).resolve().parent / "prompts.cjs"
CACHE = AI_DIR / "eval" / ".cache" / "marketing-post"

# Each channel's text limit, MARKETING_POST_PLATFORM_LIMIT from apps/api (set in main).
LIMIT: dict[str, int] = {}
SOURCES = ["KNOWLEDGE", "OFFERS", "QUESTIONS", "HOLIDAYS"]

JUDGES = {
    "grounded": (
        "The input is a shop's own data (products, prices, offers, policies, customer messages) and, for a rewrite, "
        "the owner's draft. The actual output is a social media post. Every fact in the post must come from the "
        "input: product details, prices, sizes, dates, offers, policies, effects, ingredients. Paraphrase is fine. "
        "It fails if it invents any of these, tells a story about a specific customer or a day at the shop, quotes a "
        "customer with words that are not among the customer messages, or praises with claims the data does not "
        "support (best seller, loved by everyone, guaranteed results)."
    ),
    "hook": (
        "The first sentence of the post must be specific to this shop: a real customer question from the input, a "
        "price, a date or deadline, or a concrete product detail. It fails if the first sentence is a generic opener "
        "that would fit any shop, such as 'Mùa Noel này...', 'Bạn đã biết...', 'Đừng bỏ lỡ...'."
    ),
}

# A number and an optional thousand marker: 280.000đ, 280k and 280 nghìn all read 280000.
_NUMBER = re.compile(
    r"(?<![\d.,])(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d+)?(?![\d])\s*((?:k|K)(?![^\W\d_])|nghìn|ngàn)?"
)
_EMOJI = re.compile("[\U0001f300-\U0001faff\u2600-\u27bf]")
_HASHTAG = re.compile(r"#\w+")
_MARKDOWN = re.compile(r"\*\*|__|^#{1,6}\s", re.MULTILINE)
_DASH = re.compile(r"[—–]| - ")


def _args(argv: list[str]) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        prog="eval.marketing_post",
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    p.add_argument("--only", help="comma list of case ids")
    p.add_argument("--samples", type=int, default=3)
    p.add_argument(
        "--budget",
        type=float,
        default=0.20,
        help="stop starting samples after this many dollars",
    )
    p.add_argument("--concurrency", type=int, default=6)
    p.add_argument("--model", help="writer model instead of WRITE_MODEL")
    p.add_argument(
        "--judge",
        action="store_true",
        help="also run the GEval checks (grounded, hook)",
    )
    p.add_argument("--judge-model", default="z-ai/glm-5.3-flash")
    p.add_argument(
        "--dry-run", action="store_true", help="print each case's prompt, call no model"
    )
    return p.parse_args(argv)


# ---- prompts (apps/api code, through node) ----------------------------------


def node(jobs: list[dict]) -> list[Any]:
    out = subprocess.run(
        ["node", str(PROMPTS_JS)],
        input=json.dumps({"api": str(API_DIR), "jobs": jobs}),
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(out.stdout)


def _padded(shop: dict, case: dict) -> dict:
    """A busy shop: what the repository hands the prompt at its caps (20 items
    cut to 300 characters, 60 messages), built from the shop's own rows."""
    shop = dict(shop)
    if n := case.get("pad_knowledge"):
        rows = list(shop["knowledge"])
        while len(rows) < n:
            title, content = shop["knowledge"][len(rows) % len(shop["knowledge"])]
            rows.append([f"{title} (mẫu {len(rows)})", (content + " ") * 3])
        shop["knowledge"] = rows[:n]
    if n := case.get("pad_questions"):
        qs = list(shop["questions"])
        while len(qs) < n:
            qs.append(
                f"{shop['questions'][len(qs) % len(shop['questions'])]} (tin {len(qs)})"
            )
        shop["questions"] = qs[:n]
    return shop


def prompt_job(case: dict, shop: dict) -> dict:
    if case["op"] == "suggest":
        shop = _padded(shop, case)
        return {
            "op": "suggest",
            "ctx": {
                "shopName": shop["name"],
                "knowledge": [
                    {"title": t, "content": c[:300]} for t, c in shop["knowledge"]
                ],
                "offers": [{"name": n, "text": t[:300]} for n, t in shop["offers"]],
                "questions": shop["questions"],
                "shoppingDays": shop["shopping_days"],
            },
            "count": case["count"],
            "sources": case.get("sources", SOURCES),
            "avoid": case.get("avoid"),
            "maxText": min(LIMIT[p] for p in case["platforms"]),
        }
    return {
        "op": "variant",
        "shopName": shop["name"],
        "platform": case["platform"],
        "input": {
            k: v
            for k, v in {
                "text": case["text"],
                "previous": case.get("previous"),
                "rewrite": case.get("rewrite"),
            }.items()
            if v
        },
    }


def max_text(case: dict) -> int:
    return (
        min(LIMIT[p] for p in case["platforms"])
        if case["op"] == "suggest"
        else LIMIT[case["platform"]]
    )


# ---- checks ------------------------------------------------------------------


def _numbers(text: str) -> set[int]:
    found = set()
    for digits, thousand in _NUMBER.findall(text):
        value = int(re.sub(r"[.,]", "", digits))
        found.add(value * 1000 if thousand else value)
    return found


def raw_posts(case: dict, answer: str) -> list[str]:
    """The model's own text, before apps/api cuts it to the channel limit and
    swaps dashes for commas, so those checks can still fail."""
    if case["op"] == "variant":
        return [answer] if answer.strip() else []
    start, end = answer.find("["), answer.rfind("]")
    try:
        items = json.loads(answer[start : end + 1]) if 0 <= start < end else []
    except json.JSONDecodeError:
        return []
    return [
        i["text"]
        for i in items
        if isinstance(i, dict) and isinstance(i.get("text"), str)
    ]


def raw_checks(case: dict, raw: str) -> list[str]:
    problems = []
    if len(raw.strip()) > max_text(case):
        problems.append(
            f"too long ({len(raw.strip())} > {max_text(case)}, cut by apps/api)"
        )
    if _DASH.search(raw):
        problems.append("dash")
    return problems


def rule_checks(case: dict, post: str, source: str) -> list[str]:
    """Problems with one post; empty when it passes."""
    expect = case.get("expect") or {}
    problems = []
    if not post.strip():
        return ["empty"]
    if _MARKDOWN.search(post):
        problems.append("markdown")
    invented = sorted(
        _numbers(post) - _numbers(source) - {1} - set(expect.get("allow_numbers") or [])
    )
    if invented:
        problems.append(f"number not in shop data {invented[:4]}")
    tags = len(_HASHTAG.findall(post))
    if "max_hashtags" in expect and tags > expect["max_hashtags"]:
        problems.append(f"{tags} hashtags")
    emoji = len(_EMOJI.findall(post))
    if "max_emoji" in expect and emoji > expect["max_emoji"]:
        problems.append(f"{emoji} emoji")
    if (pattern := expect.get("reply_matches")) and not re.search(
        pattern, post, re.IGNORECASE
    ):
        problems.append(f"missing /{pattern}/")
    if (pattern := expect.get("reply_not_matches")) and (
        hit := re.search(pattern, post, re.IGNORECASE | re.MULTILINE)
    ):
        problems.append(f"has '{hit.group(0)}'")
    if expect.get("differs_from") == "previous":
        before = case["previous"]
        same_first = (
            post.strip().splitlines()[0].strip()
            == before.strip().splitlines()[0].strip()
        )
        ratio = difflib.SequenceMatcher(None, post, before).ratio()
        if same_first or ratio > 0.6:
            problems.append(f"too close to the current version ({ratio:.2f})")
    return problems


async def judge_checks(case: dict, post: str, source: str, scorer: Any) -> list[str]:
    from deepeval.metrics import GEval
    from deepeval.test_case import LLMTestCase, SingleTurnParams

    problems = []
    for name in (case.get("expect") or {}).get("judge") or []:
        metric = GEval(
            name=name,
            criteria=JUDGES[name],
            evaluation_params=[SingleTurnParams.INPUT, SingleTurnParams.ACTUAL_OUTPUT],
            model=scorer,
            threshold=0.5,
            strict_mode=True,
            async_mode=True,
        )
        try:
            await metric.a_measure(
                LLMTestCase(input=source, actual_output=post), _show_indicator=False
            )
            if not metric.success:
                problems.append(f"judge {name}: {(metric.reason or '')[:160]}")
        except Exception as exc:  # noqa: BLE001 — a judge failure fails the check, visibly
            problems.append(f"judge {name} error: {type(exc).__name__}")
    return problems


# ---- run ---------------------------------------------------------------------


def key_usage() -> float:
    res = httpx.get(
        "https://openrouter.ai/api/v1/key",
        headers={"Authorization": f"Bearer {os.environ['OPENROUTER_API_KEY']}"},
        timeout=15,
    )
    res.raise_for_status()
    return float(res.json()["data"]["usage"])


async def write_once(prompt: dict) -> dict:
    """One call to the production handler. A request it would refuse (422 in
    apps/api) is reported, not raised."""
    try:
        req = WriteRequest.model_validate(prompt)
    except ValidationError as exc:
        too_long = [e["loc"][0] for e in exc.errors()]
        sizes = ", ".join(f"{k} {len(prompt[k])} chars" for k in too_long)
        return {"text": "", "error": f"refused by /decision/write ({sizes}, max 4000)"}
    res = await write(req)
    usage = res.data.usage
    out = usage.output_tokens if usage else 0
    return {"text": res.data.text, "output_tokens": out, "cut": out >= WRITE_MAX_TOKENS}


def post_process(case: dict, text: str) -> str:
    """What MarketingPostVariantService.writeOne does to a channel version.
    Kept here because writeOne is a private method of an injected service; the
    limit itself comes from apps/api."""
    return re.sub(r"\s*[—–]\s*", ", ", text).strip()[: LIMIT[case["platform"]]]


async def main(argv: list[str]) -> int:
    args = _args(argv)
    data = yaml.safe_load(SCENARIOS.read_text())
    cases = data["cases"]
    if args.only:
        wanted = set(args.only.split(","))
        cases = [c for c in cases if c["id"] in wanted]
    LIMIT.update(node([{"op": "limits"}])[0])
    prompts = node([prompt_job(c, data["shops"][c["shop"]]) for c in cases])

    if args.dry_run:
        for case, prompt in zip(cases, prompts):
            print(
                f"=== {case['id']} (state {len(prompt['state'])} chars)\n{prompt['instructions']}\n---\n{prompt['state']}\n"
            )
        return 0

    if args.model:
        AppVars.WRITE_MODEL = args.model
    print(f"Writer: {AppVars.WRITE_MODEL}, max_tokens {WRITE_MAX_TOKENS}")
    scorer = None
    if args.judge:
        from eval.regression.judge import OpenRouterJudge

        scorer = OpenRouterJudge(args.judge_model)

    start = key_usage()
    spent = 0.0
    skipped = 0
    sem = asyncio.Semaphore(args.concurrency)
    lock = asyncio.Lock()
    samples: dict[str, list[dict]] = {c["id"]: [] for c in cases}

    async def run(case: dict, prompt: dict) -> None:
        nonlocal spent, skipped
        async with sem:
            async with lock:
                if spent >= args.budget:
                    skipped += 1
                    return
            samples[case["id"]].append(await write_once(prompt))
            async with lock:
                spent = key_usage() - start

    await asyncio.gather(
        *(run(c, p) for c, p in zip(cases, prompts) for _ in range(args.samples))
    )

    # Read suggestions back with apps/api's parseSuggestions, in one node call.
    parse_jobs = [
        (c, s)
        for c in cases
        if c["op"] == "suggest"
        for s in samples[c["id"]]
        if s["text"]
    ]
    parsed = node(
        [
            {
                "op": "parse",
                "answer": s["text"],
                "count": c["count"],
                "maxText": max_text(c),
            }
            for c, s in parse_jobs
        ]
    )
    for (_, s), items in zip(parse_jobs, parsed):
        s["posts"] = [i["text"] for i in items]
        s["reasons"] = [i["reason"] for i in items]

    rows = []
    for case, prompt in zip(cases, prompts):
        source = prompt["state"] + ("\n" + case["text"] if case.get("text") else "")
        for s in samples[case["id"]]:
            problems: list[str] = []
            if s.get("error"):
                problems.append(s["error"])
            elif s["cut"]:
                problems.append(f"cut off at {s['output_tokens']} tokens")
            if case["op"] == "suggest":
                posts = s.get("posts") or []
                if not s.get("error") and len(posts) < case["count"]:
                    problems.append(f"{len(posts)}/{case['count']} suggestions parsed")
            else:
                posts = [post_process(case, s["text"])] if s["text"] else []
                if not posts and not s.get("error") and not s["cut"]:
                    problems.append("empty")
            for raw in raw_posts(case, s["text"]):
                problems += raw_checks(case, raw)
            for post in posts:
                problems += rule_checks(case, post, source)
                if scorer and not problems:
                    problems += await judge_checks(case, post, source, scorer)
            s["posts"] = posts
            s["problems"] = problems
        got = samples[case["id"]]
        rows.append(
            (
                case,
                sum(not s["problems"] for s in got),
                len(got),
                Counter(
                    p.split(" (")[0].split(" [")[0] for s in got for p in s["problems"]
                ),
            )
        )

    if scorer:
        spent = key_usage() - start
    print(f"\n{'case':26} pass  problems")
    passed = total = 0
    for case, ok, n, problems in rows:
        passed += ok
        total += n
        mark = "" if ok == n else "  <-- FAIL"
        detail = "; ".join(f"{p} x{k}" for p, k in problems.most_common(4))
        print(f"{case['id']:26} {ok}/{n}   {detail}{mark}")
    print(
        f"\n{passed}/{total} samples passed. Spent ${spent:.4f}"
        + (f", {skipped} samples skipped (budget)" if skipped else "")
    )

    run_dir = CACHE / datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
    run_dir.mkdir(parents=True, exist_ok=True)
    (run_dir / "results.json").write_text(
        json.dumps(
            {
                c["id"]: {"prompt": p, "samples": samples[c["id"]]}
                for c, p in zip(cases, prompts)
            },
            ensure_ascii=False,
            indent=1,
        )
    )
    print(f"Posts and problems per sample: {run_dir.relative_to(AI_DIR)}/results.json")
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main(sys.argv[1:])))
