"""The bundled system prompt's handoff rule (#281)."""
from __future__ import annotations

from importlib.resources import files

AGENT_MD = files("eccho_ai.llm.prompts").joinpath("AGENT.md").read_text(encoding="utf-8")


def _escalation_block() -> str:
    start = AGENT_MD.index("<escalation>")
    return AGENT_MD[start : AGENT_MD.index("</escalation>", start)]


def test_handoff_rule_covers_operator_instructions_not_only_customer_asks():
    block = " ".join(_escalation_block().split())
    assert "whenever your instructions call for handing the conversation to a person" in block
    assert "when a confirmed order has no order tool to place it" in block


def test_order_placed_by_a_tool_is_not_an_example_of_a_handoff():
    # #288: "after an order is confirmed" made agents hand off every order
    # their order tool had already placed, whatever the owner chose.
    block = " ".join(_escalation_block().split())
    assert "after an order is confirmed" not in block


def test_handoff_rule_refers_to_the_marker_not_a_tag_name():
    block = _escalation_block()
    assert '"(triggers handoff)"' in block
    for seeded_name in ("New order", "Complaint", "Angry"):
        assert seeded_name not in block


def test_upset_or_complaining_customer_is_handed_over_in_the_same_turn():
    # #282: the agent apologised and kept asking whether the customer wanted
    # someone else instead of handing over.
    block = " ".join(_escalation_block().split())
    assert "angry, complaining, or clearly escalating" in block
    assert "in that same reply" in block
    assert "Do not only apologize" in block
    assert "do not ask whether they want to talk to someone" in block


def test_upset_customer_is_described_by_its_signs():
    # #191: a late-order complaint with "😤" was answered with an apology
    # and a question for the order number, without a handover.
    block = " ".join(_escalation_block().split())
    assert "A customer is upset when they complain (a late, missing or wrong order" in block
    assert "😤" in block
    assert "in that same reply, even if you could also help" in block


def test_the_handover_reply_neither_pitches_nor_asks_for_details():
    # #558: a dental agent pitched the clinic to an upset patient; others
    # handed over, then asked for a phone or order number in the same reply.
    # Widening the upset definition here (blame, sarcasm) cut Gemini 2.5
    # Flash's handover on a plain complaint from 10/10 to 5/10, so it stays.
    block = " ".join(_escalation_block().split())
    assert "do not promote the business or ask for order numbers, phone numbers or photos" in block


def test_what_staff_handled_is_not_handed_over_again():
    # Staff confirmed a handed-over order and switched the bot back on; when
    # the customer answered the staff's question the bot handed the same
    # order over again. apps/api starts staff replies with "[Staff]" and
    # leaves a "[Handled by staff]" note when staff hand the conversation back.
    block = " ".join(_escalation_block().split())
    assert 'start with "[Staff]" were written by a staff member' in block
    assert 'A "[Handled by staff]" note in the chat history means staff took care' in block
    assert "do not hand that over again" in block
    assert "A new request after the note" in block


def test_messages_staff_left_unanswered_are_answered():
    # 97459a6b: staff switched the bot back on without replying, and the
    # customer's combo question was never answered. apps/api now puts the
    # note before those messages and runs a turn on them.
    block = " ".join(_escalation_block().split())
    assert "Customer messages right after the note came in while staff had the chat" in block
    assert "answer every one of them now" in block
    assert "never ask the customer to send them again" in block


def test_unsure_handoff_is_made_in_the_same_reply():
    # Water44 (2026-10-20): with "when unsure, hand over" the agent told a
    # customer asking for the menu that the team would check, without the
    # handoff call, and kept taking the order.
    block = " ".join(_escalation_block().split())
    assert "cannot give what the customer asks for (a menu, a price, a time)" in block
    assert "make that call in the same reply, even while you are taking an order" in block
    assert "Never say you will check with, pass something to, or have the team confirm" in block


def test_the_prompt_saves_orders_only_when_no_tool_places_them():
    # record_order (a note for staff) is gone for good; save_order saves a
    # real order for shops that manage orders in Ecbot, and the agent's own
    # instructions still decide whether to hand over.
    assert "record_order" not in AGENT_MD
    block = " ".join(AGENT_MD.split("<orders>")[1].split("</orders>")[0].split())
    assert "Use it only when no other tool places orders" in block
    assert "never guess it" in block
    assert "not save_order, say whether to hand the conversation over" in block
