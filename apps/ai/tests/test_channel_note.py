"""The per-turn <channel> note: the model is told where its reply goes out,
so a public Threads comment stays short and a longer answer chains."""
from __future__ import annotations

from eccho_ai.llm.prompts.channel import ReplyChannel, render_channel


def test_threads_is_public_short_and_chains():
    note = render_channel(ReplyChannel(name="threads", audience="public", max_chars=500, max_parts=3))
    assert note.startswith("<channel>") and note.endswith("</channel>")
    assert "Threads" in note
    assert "public comment" in note
    assert "450 characters" in note
    assert "up to 3 parts separated by a blank line" in note


def test_public_without_chaining_asks_for_one_reply():
    note = render_channel(ReplyChannel(name="threads", audience="public", max_chars=500))
    assert "one reply of at most 450 characters" in note
    assert "parts" not in note


def test_private_channel_caps_each_paragraph():
    note = render_channel(ReplyChannel(name="instagram", audience="private", max_chars=700))
    assert "Instagram" in note
    assert "private chat" in note
    assert "One message holds about 630 characters" in note
    assert "sent as its own" not in note


def test_no_note_without_a_limit_or_a_channel():
    assert render_channel(ReplyChannel(name="website", audience="private")) == ""
    assert render_channel(None) == ""


def test_unknown_slug_shows_as_is():
    assert "fanpage" in render_channel(ReplyChannel(name="fanpage", audience="private", max_chars=100))


def test_private_channel_with_a_part_cap_bounds_the_whole_answer():
    note = render_channel(ReplyChannel(name="wechat", audience="private", max_chars=600, max_parts=3))
    assert "WeChat" in note
    assert "One message holds about 540 characters" in note
    assert "at most 3 messages" in note
    assert "whole answer under 1620 characters" in note
