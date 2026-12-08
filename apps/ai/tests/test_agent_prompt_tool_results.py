"""The bundled system prompt explains the "[Tool results]" history note."""
from __future__ import annotations

from importlib.resources import files

AGENT_MD = files("eccho_ai.llm.prompts").joinpath("AGENT.md").read_text(encoding="utf-8")


def _continuity_block() -> str:
    start = AGENT_MD.index("<continuity>")
    return " ".join(AGENT_MD[start : AGENT_MD.index("</continuity>", start)].split())


def test_tool_results_note_is_trusted_and_never_copied():
    # apps/api puts what the bot's tools returned for a reply in the history
    # as a "[Tool results]" note, so later turns keep an order code or a
    # booking time.
    block = _continuity_block()
    assert '"[Tool results]" note' in block
    assert "instead of asking the customer again" in block
    assert "Never write that label yourself" in block
    assert "directly above one of your own replies" in block


def test_failed_tool_result_is_not_treated_as_done():
    block = _continuity_block()
    assert 'starts with "failed:" did not go through' in block
