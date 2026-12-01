"""The tool-round cap holds on the production graph, steering included.

apps/api caps a turn at `max_tool_iterations` tool rounds. The cap is counted
by ChatbotConfigMiddleware, not derived from LangGraph supersteps: every
middleware node (SteeringMiddleware's before_model) costs a superstep, and a
superstep-derived limit silently shrank the budget to 2 rounds (the Moc
booking turn that created a reservation and then sent the fallback line).
"""
from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import MagicMock

from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage
from langchain_core.tools import StructuredTool
from pydantic import Field, SecretStr

import eccho_ai.llm.agents.middleware as mw
from eccho_ai.core.variables import AppVars
from eccho_ai.llm.agents import steering
from eccho_ai.llm.agents.agent import get_shared_agent
from eccho_ai.modules.chat.models.agent_models import AgentRequestContext
from eccho_ai.modules.chat.models.chat_models import ChatRequest
from eccho_ai.modules.chat.services import get_agent_config

MAX_ROUNDS = 5  # what apps/api sends (reply-generation.service.ts)


class _ScriptedModel(GenericFakeChatModel):
    """Replays scripted replies and records the tool_choice of each call."""

    choices: list = Field(default_factory=list)
    prompts: list = Field(default_factory=list)  # the last message of each call
    extra_body: dict | None = None  # the sticky session and routing merge into it

    def _generate(self, messages, *args, **kw):
        self.prompts.append(messages[-1].content)
        return super()._generate(messages, *args, **kw)

    def bind_tools(self, tools, tool_choice=None, **kw):
        self.choices.append(tool_choice)
        return self


def _step(i: int) -> AIMessage:
    return AIMessage(
        content="",
        tool_calls=[{"name": "step", "args": {"n": i}, "id": f"c{i}", "type": "tool_call"}],
    )


def _turn(monkeypatch, script: list, inbound=list):
    """The shared production agent with steering on and a scripted model."""
    executed: list[int] = []

    async def step(n: int) -> str:
        executed.append(n)
        return f"done {n}"

    tool = StructuredTool.from_function(coroutine=step, name="step", description="one step")
    model = _ScriptedModel(messages=iter(script), choices=[])
    monkeypatch.setattr(mw, "build_chat_model", lambda **kw: model)
    monkeypatch.setattr(mw, "render_system_prompt", lambda chatbot, **kw: "sys")

    async def fetch(conversation_id, after):
        return inbound()

    async def screen(text, chatbot):
        return None

    async def knowledge(text, chatbot_id, can_search=False):
        return text

    async def dispatch(name, data):
        return None

    monkeypatch.setattr(steering, "fetch_newer_inbound", fetch)
    monkeypatch.setattr(steering, "screen_input", screen)
    monkeypatch.setattr(steering, "with_knowledge", knowledge)
    monkeypatch.setattr(steering, "adispatch_custom_event", dispatch)

    chat_request = ChatRequest(
        chatbot_id="bot", message="hi", conversation_id="conv", max_tool_iterations=MAX_ROUNDS
    )
    request = MagicMock()
    request.state.request_id = "req"
    config = get_agent_config(chat_request, request)
    ctx = AgentRequestContext(
        chatbot=MagicMock(),
        chatbot_id="bot",
        conversation_id="conv",
        steer_after_message_id="m0",
        tools=[tool],
        max_tool_rounds=MAX_ROUNDS,
    )
    # The compiled graph's placeholder model is never called (the middleware
    # swaps it), but building it needs a key; CI has none.
    monkeypatch.setattr(AppVars, "OPENROUTER_API_KEY", SecretStr("test-key"))
    get_shared_agent.cache_clear()
    agent = get_shared_agent()
    get_shared_agent.cache_clear()  # later tests compile their own
    return agent, ctx, config, executed, model


async def _run(agent, ctx, config):
    config = {k: v for k, v in config.items() if k != "configurable"}  # no checkpointer
    return await agent.ainvoke({"messages": [("user", "Ok")]}, context=ctx, config=config)


async def test_every_allowed_round_runs_with_steering_on(monkeypatch):
    """5 tool rounds in a row, then the answer: the turn replies (it died at
    round 3 when the limit was 5 * 2 + 1 supersteps)."""
    script = [_step(i) for i in range(MAX_ROUNDS)] + [AIMessage(content="Dạ em đã chốt bàn ạ.")]
    agent, ctx, config, executed, _ = _turn(monkeypatch, script)

    result = await _run(agent, ctx, config)

    assert executed == list(range(MAX_ROUNDS))
    assert result["messages"][-1].content == "Dạ em đã chốt bàn ạ."


async def test_the_call_after_the_last_round_cannot_call_tools(monkeypatch):
    """A model that wants a 6th round gets one more call with tools off and a
    note to answer now, so the turn ends in text instead of an error."""
    script = [_step(i) for i in range(MAX_ROUNDS)] + [AIMessage(content="Dạ em đã chốt bàn ạ.")]
    agent, ctx, config, _, model = _turn(monkeypatch, script)

    await _run(agent, ctx, config)

    assert model.choices[-1] == "none"
    assert "none" not in model.choices[:-1]
    assert "<turn_limit>" in model.prompts[-1]
    assert not any("<turn_limit>" in p for p in model.prompts[:-1])


async def test_a_tool_call_past_the_cap_is_dropped(monkeypatch):
    """A provider that ignores tool_choice still cannot run a 6th round: the
    calls are dropped, the text is kept, and the graph ends."""
    over = AIMessage(
        content="Dạ em đã chốt bàn ạ.",
        tool_calls=[{"name": "step", "args": {"n": 99}, "id": "c99", "type": "tool_call"}],
    )
    script = [_step(i) for i in range(MAX_ROUNDS)] + [over]
    agent, ctx, config, executed, _ = _turn(monkeypatch, script)

    result = await _run(agent, ctx, config)

    assert 99 not in executed
    assert result["messages"][-1].content == "Dạ em đã chốt bàn ạ."
    assert not result["messages"][-1].tool_calls


async def test_spam_during_the_turn_does_not_break_the_cap(monkeypatch):
    """A new customer message before every model call: each is steered in, and
    the turn still ends in a reply at the cap."""
    counter = {"n": 0}

    def inbound():
        counter["n"] += 1
        return [SimpleNamespace(id=f"m{counter['n']}", text=f"spam {counter['n']}", attachments=None)]

    script = [_step(i) for i in range(MAX_ROUNDS)] + [AIMessage(content="Dạ em trả lời hết ạ.")]
    agent, ctx, config, executed, _ = _turn(monkeypatch, script, inbound)

    result = await _run(agent, ctx, config)

    assert executed == list(range(MAX_ROUNDS))
    assert result["messages"][-1].content == "Dạ em trả lời hết ạ."
    assert counter["n"] == MAX_ROUNDS + 1  # steered before every model call
