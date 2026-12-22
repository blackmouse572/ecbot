"""Per-turn note on the channel the reply goes out on.

apps/api sends each platform channel's reply shape (its adapter's
`capabilities.reply`): who can read the reply, how much one message holds,
and whether a longer answer chains into parts (Threads). The same agent
answers on every channel, so the note rides the newest human turn next to
<current_time> instead of the compiled prompt, and the agent's own reply
length setting still applies on top.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

NAMES = {
    "messenger": "Messenger",
    "instagram": "Instagram",
    "threads": "Threads",
    "zalo": "Zalo",
    "whatsapp": "WhatsApp",
    "telegram": "Telegram",
    "tiktok": "TikTok",
    "shopee": "Shopee",
    "wechat": "WeChat",
    "kakao": "KakaoTalk",
}

# Told a bit under the real cap: models count characters loosely.
_MARGIN = 0.9


class ReplyChannel(BaseModel):
    name: str = Field(..., description="The channel's slug (threads, instagram, ...).")
    audience: Literal["public", "private"]
    max_chars: int | None = Field(None, ge=1, description="Characters one message holds; None for no limit.")
    max_parts: int | None = Field(None, ge=1, description="Set when a longer answer chains into this many replies.")


def render_channel(channel: ReplyChannel | None) -> str:
    """The <channel> block, or "" when there is nothing to fit (no channel,
    or a private one with no limit, like the website widget)."""
    if channel is None:
        return ""
    name = NAMES.get(channel.name, channel.name)
    limit = int(channel.max_chars * _MARGIN) if channel.max_chars else None
    if channel.audience == "public":
        lines = [f"You are replying on {name}, in a public comment anyone can read. Keep it short."]
        if limit and channel.max_parts and channel.max_parts > 1:
            lines.append(
                f"Answer in one reply of at most {limit} characters. Only when the question really "
                f"needs more, write up to {channel.max_parts} parts separated by a blank line: each "
                f"part is posted as its own reply under the one before, so keep each under {limit} "
                "characters and make it read well on its own."
            )
        elif limit:
            lines.append(f"Answer in one reply of at most {limit} characters.")
    elif limit and channel.max_parts:
        # WeChat and KakaoTalk send at most this many messages per customer
        # message; anything past the last one is cut.
        lines = [
            (
                f"You are replying on {name}, in a private chat. One message holds about {limit} "
                f"characters and a reply goes out in at most {channel.max_parts} messages, so keep "
                f"every paragraph under {limit} characters and the whole answer under "
                f"{limit * channel.max_parts} characters."
            )
        ]
    elif limit:
        lines = [
            (
                f"You are replying on {name}, in a private chat. One message holds about {limit} "
                "characters, so keep every paragraph under that."
            )
        ]
    else:
        return ""
    return "<channel>" + " ".join(lines) + "</channel>"
