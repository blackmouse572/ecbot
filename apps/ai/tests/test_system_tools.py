"""Functional tests for the agent's customer-aware system tools (#174).

We patch:
  - `_get_customer_id` to inject the runtime customer id (the production helper
    reads from `langgraph.runtime.get_runtime`, which has no context outside an
    actual agent run);
  - `ApiClient.get_instance` so write tools call a stub instead of HTTP.
"""
from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from eccho_ai.llm.tools import system_tools as system_tools_module
from eccho_ai.llm.tools.system_tools import (
    SYSTEM_TOOLS,
    apply_customer_tag,
    cancel_followup,
    get_customer_field,
    list_customer_fields,
    list_pending_followups,
    remove_customer_tag,
    schedule_followup,
    set_customer_field,
    set_marketing_permission,
    update_customer_profile,
)


def test_six_customer_tools_are_registered_subset_of_system_tools():
    names = {t.name for t in SYSTEM_TOOLS}
    assert {
        "get_customer_field",
        "list_customer_fields",
        "set_customer_field",
        "update_customer_profile",
        "apply_customer_tag",
        "remove_customer_tag",
    } <= names


# ─── No-context behaviour ────────────────────────────────────────────────────


async def test_get_customer_field_returns_none_when_no_context(monkeypatch):
    monkeypatch.setattr(system_tools_module, "_get_customer_id", lambda: None)
    result = await get_customer_field.ainvoke({"key": "anything"})
    assert result is None


async def test_list_customer_fields_returns_empty_list_when_no_context(monkeypatch):
    monkeypatch.setattr(system_tools_module, "_get_customer_id", lambda: None)
    result = await list_customer_fields.ainvoke({})
    assert result == []


async def test_set_customer_field_errors_when_no_context(monkeypatch):
    monkeypatch.setattr(system_tools_module, "_get_customer_id", lambda: None)
    result = await set_customer_field.ainvoke({"key": "phone", "value": "0901"})
    assert result == {"error": "no customer context"}


async def test_update_customer_profile_errors_when_no_context(monkeypatch):
    monkeypatch.setattr(system_tools_module, "_get_customer_id", lambda: None)
    result = await update_customer_profile.ainvoke({"phone": "0901"})
    assert result == {"error": "no customer context"}


async def test_apply_customer_tag_errors_when_no_customer_on_a_live_chat(monkeypatch):
    # A live conversation whose customer could not be created (plan limit).
    monkeypatch.setattr(system_tools_module, "_get_customer_id", lambda: None)
    monkeypatch.setattr(system_tools_module, "_is_test_chat", lambda: False)
    monkeypatch.setattr(system_tools_module, "_get_session_id", lambda: None)
    result = await apply_customer_tag.ainvoke({"name": "VIP"})
    assert result["error"] == "no customer context"
    assert "staff" in result["instruction"]


# ─── Test chat (preview): checked against the real tags, nothing written ─────

_TAGS = [("Cần nhân viên", True), ("Khiếu nại", True), ("VIP", False)]


def _patch_test_chat(monkeypatch, tags=_TAGS):
    monkeypatch.setattr(system_tools_module, "_get_customer_id", lambda: None)
    monkeypatch.setattr(system_tools_module, "_is_test_chat", lambda: True)
    monkeypatch.setattr(system_tools_module, "_workspace_tags", AsyncMock(return_value=tags))

    class _NoCalls:
        async def post(self, path, json):  # pragma: no cover - must not run
            raise AssertionError(f"test chat must not write: {path}")

    monkeypatch.setattr(
        system_tools_module.ApiClient, "get_instance", staticmethod(lambda: _NoCalls())
    )


async def test_test_chat_simulates_a_handoff_tag(monkeypatch):
    _patch_test_chat(monkeypatch)
    result = await apply_customer_tag.ainvoke({"name": "Cần nhân viên"})
    assert result == {"ok": True, "preview": True, "triggeredHandoff": True}


async def test_test_chat_simulates_a_plain_tag_without_handoff(monkeypatch):
    _patch_test_chat(monkeypatch)
    result = await apply_customer_tag.ainvoke({"name": "VIP"})
    assert result == {"ok": True, "preview": True, "triggeredHandoff": False}


async def test_test_chat_accepts_the_name_with_its_emoji(monkeypatch):
    _patch_test_chat(monkeypatch)
    result = await apply_customer_tag.ainvoke({"name": "Khiếu nại 🚨"})
    assert result["triggeredHandoff"] is True


async def test_test_chat_rejects_an_invented_tag_and_lists_the_real_ones(monkeypatch):
    _patch_test_chat(monkeypatch)
    result = await apply_customer_tag.ainvoke({"name": "Hỗ trợ kỹ thuật"})
    assert "ok" not in result
    assert result["validTags"] == ["Cần nhân viên", "Khiếu nại", "VIP"]
    assert "again" in result["instruction"]
    assert "Do not tell the customer a staff member will take over" in result["instruction"]


async def test_remove_customer_tag_errors_when_no_context(monkeypatch):
    monkeypatch.setattr(system_tools_module, "_get_customer_id", lambda: None)
    result = await remove_customer_tag.ainvoke({"name": "VIP"})
    assert result == {"error": "no customer context"}


# ─── Write-tool routing through ApiClient ────────────────────────────────────


def _patch_runtime(monkeypatch, *, customer_id: str | None, session_id: str | None = None):
    monkeypatch.setattr(
        system_tools_module, "_get_customer_id", lambda: customer_id
    )
    monkeypatch.setattr(
        system_tools_module, "_get_session_id", lambda: session_id
    )


def _stub_api_client(monkeypatch, *, response):
    """Replace ApiClient.get_instance with a stub whose .post records the call."""
    calls: list[tuple[str, dict]] = []

    class _Stub:
        async def post(self, path: str, json: dict):
            calls.append((path, json))
            return response

    monkeypatch.setattr(
        system_tools_module.ApiClient, "get_instance", staticmethod(lambda: _Stub())
    )
    return calls


async def test_set_customer_field_posts_to_apps_api_with_key_and_value(monkeypatch):
    _patch_runtime(monkeypatch, customer_id="cust-1")
    calls = _stub_api_client(monkeypatch, response={"ok": True})

    result = await set_customer_field.ainvoke(
        {"key": "favourite_drink", "value": "cà phê sữa đá"}
    )

    assert result == {"ok": True}
    assert calls == [
        (
            "/system/customers/cust-1/fields",
            {"key": "favourite_drink", "value": "cà phê sữa đá"},
        )
    ]


async def test_apply_customer_tag_posts_with_tag_name_and_conversation_id(monkeypatch):
    _patch_runtime(monkeypatch, customer_id="cust-1", session_id="conv-1")
    calls = _stub_api_client(
        monkeypatch, response={"ok": True, "triggeredHandoff": True}
    )

    result = await apply_customer_tag.ainvoke({"name": "Needs human"})

    assert result == {"ok": True, "triggeredHandoff": True}
    assert calls == [
        (
            "/system/customers/cust-1/tags/apply",
            {"tagName": "Needs human", "conversationId": "conv-1"},
        )
    ]


async def test_apply_customer_tag_omits_conversation_id_when_session_missing(monkeypatch):
    # When LangGraph doesn't expose a thread_id, the tool still applies the tag
    # but the API will skip handoff (and log a warning).
    _patch_runtime(monkeypatch, customer_id="cust-1", session_id=None)
    calls = _stub_api_client(
        monkeypatch, response={"ok": True, "triggeredHandoff": False}
    )

    await apply_customer_tag.ainvoke({"name": "VIP"})

    path, body = calls[0]
    assert path == "/system/customers/cust-1/tags/apply"
    assert body == {"tagName": "VIP"}


# ─── Followup tools (#140) ───────────────────────────────────────────────────


def _patch_followup_ctx(monkeypatch, ctx):
    monkeypatch.setattr(system_tools_module, "_get_followup_context", lambda: ctx)


def _stub_api_client_all(monkeypatch, *, post=None, get=None, delete=None):
    calls: dict[str, list] = {"post": [], "get": [], "delete": []}

    class _Stub:
        async def post(self, path, json):
            calls["post"].append((path, json))
            return post
        async def get(self, path, params=None):
            calls["get"].append((path, params))
            return get
        async def delete(self, path, params=None):
            calls["delete"].append((path, params))
            return delete

    monkeypatch.setattr(
        system_tools_module.ApiClient, "get_instance", staticmethod(lambda: _Stub())
    )
    return calls


def test_fourteen_system_tools_registered():
    assert len(SYSTEM_TOOLS) == 14
    names = {t.name for t in SYSTEM_TOOLS}
    assert {
        "save_order",
        "schedule_followup",
        "list_pending_followups",
        "cancel_followup",
        "send_image",
        "send_media",
        "end_without_reply",
    } <= names


async def test_end_without_reply_ends_the_turn_at_the_call():
    # The model writing "No reply needed." after the call would reach the customer.
    assert system_tools_module.end_without_reply.return_direct is True
    out = await system_tools_module.end_without_reply.ainvoke({"reason": "customer said ok"})
    assert out == {"ok": True}


async def test_schedule_followup_no_context_returns_error(monkeypatch):
    _patch_followup_ctx(monkeypatch, None)
    result = await schedule_followup.ainvoke(
        {"delay_minutes": 30, "prompt": "check payment", "reason": "payment_check"}
    )
    assert result["error"] == "no conversation context"
    # Test chat has no conversation: the agent must not promise a reminder.
    assert "Do not promise" in result["instruction"]


async def test_schedule_followup_posts_full_payload(monkeypatch):
    _patch_followup_ctx(monkeypatch, {
        "conversation_id": "conv-1", "chatbot_id": "cb-1", "user_id": "psid-1",
        "provider_id": "acc-1", "customer_id": "cust-1", "contact_point_id": "cp-1",
    })
    calls = _stub_api_client_all(monkeypatch, post={"followupId": "f-1"})
    result = await schedule_followup.ainvoke(
        {"delay_minutes": 30, "prompt": "check payment", "reason": "payment_check"}
    )
    assert result == {"followupId": "f-1"}
    path, body = calls["post"][0]
    assert path == "/system/followups"
    assert body == {
        "conversationId": "conv-1", "chatbotId": "cb-1", "userId": "psid-1",
        "providerId": "acc-1", "customerId": "cust-1", "contactPointId": "cp-1",
        "delayMinutes": 30, "prompt": "check payment", "reason": "payment_check",
        "triggerMessageId": None,
    }


async def test_schedule_followup_includes_trigger_message_id(monkeypatch):
    _patch_followup_ctx(monkeypatch, {
        "conversation_id": "conv-1", "chatbot_id": "cb-1", "user_id": "psid-1",
        "provider_id": "acc-1", "customer_id": "cust-1", "contact_point_id": "cp-1",
        "trigger_message_id": "msg-9",
    })
    calls = _stub_api_client_all(monkeypatch, post={"followupId": "f-1"})
    await schedule_followup.ainvoke(
        {"delay_minutes": 30, "prompt": "check payment", "reason": "payment_check"}
    )
    _, body = calls["post"][0]
    assert body["triggerMessageId"] == "msg-9"


async def test_schedule_followup_trigger_message_id_null_when_absent(monkeypatch):
    _patch_followup_ctx(monkeypatch, {
        "conversation_id": "conv-1", "chatbot_id": "cb-1", "user_id": "psid-1",
        "provider_id": "acc-1", "customer_id": None, "contact_point_id": None,
        "trigger_message_id": None,
    })
    calls = _stub_api_client_all(monkeypatch, post={"followupId": "f-1"})
    await schedule_followup.ainvoke(
        {"delay_minutes": 5, "prompt": "x", "reason": "r"}
    )
    _, body = calls["post"][0]
    assert body["triggerMessageId"] is None


async def test_list_pending_followups_maps_fields(monkeypatch):
    _patch_followup_ctx(monkeypatch, {"conversation_id": "conv-1"})
    _stub_api_client_all(monkeypatch, get=[
        {"followupId": "f-1", "reason": "payment_check", "firesInMinutes": 20}
    ])
    result = await list_pending_followups.ainvoke({})
    assert result == [
        {"followup_id": "f-1", "reason": "payment_check", "fires_in_minutes": 20}
    ]


async def test_cancel_followup_deletes(monkeypatch):
    _patch_followup_ctx(monkeypatch, {"conversation_id": "conv-1"})
    calls = _stub_api_client_all(monkeypatch, delete={"cancelled": True})
    result = await cancel_followup.ainvoke({"followup_id": "f-1"})
    assert result == {"cancelled": True}
    assert calls["delete"] == [
        ("/system/followups/f-1", {"conversationId": "conv-1"})
    ]


async def test_cancel_followup_no_context_returns_error(monkeypatch):
    _patch_followup_ctx(monkeypatch, None)
    result = await cancel_followup.ainvoke({"followup_id": "f-1"})
    assert result == {"error": "no conversation context"}


async def test_cancel_followup_no_conversation_id_returns_error(monkeypatch):
    _patch_followup_ctx(monkeypatch, {"conversation_id": None})
    result = await cancel_followup.ainvoke({"followup_id": "f-1"})
    assert result == {"error": "no conversation context"}


# ─── API failures on a live channel (review of #193) ─────────────────────────


def _stub_api_client_failing(monkeypatch):
    class _Stub:
        async def post(self, path, json):
            raise system_tools_module.ApiClientError("apps/api 503")

    monkeypatch.setattr(
        system_tools_module.ApiClient, "get_instance", staticmethod(lambda: _Stub())
    )


async def test_live_unknown_tag_lists_the_real_ones(monkeypatch):
    _patch_runtime(monkeypatch, customer_id="cust-1", session_id="conv-1")
    monkeypatch.setattr(system_tools_module, "_workspace_tags", AsyncMock(return_value=_TAGS))

    class _Stub:
        async def post(self, path, json):
            raise system_tools_module.ApiClientError(
                "POST /tags/apply failed: 404 customerTag.error.notFound", status_code=404
            )

    monkeypatch.setattr(
        system_tools_module.ApiClient, "get_instance", staticmethod(lambda: _Stub())
    )
    result = await apply_customer_tag.ainvoke({"name": "Handoff"})
    assert result["validTags"] == ["Cần nhân viên", "Khiếu nại", "VIP"]
    assert "again" in result["instruction"]


def _stub_api_404(monkeypatch):
    class _Stub:
        async def post(self, path, json):
            raise system_tools_module.ApiClientError("POST failed: 404 Not found", status_code=404)

    monkeypatch.setattr(
        system_tools_module.ApiClient, "get_instance", staticmethod(lambda: _Stub())
    )


async def test_live_404_on_a_real_tag_means_the_customer_is_gone(monkeypatch):
    # apps/api 404s on a missing customer too; the name was right, so a retry
    # with another name would only loop until the iteration cap.
    _patch_runtime(monkeypatch, customer_id="cust-gone", session_id="conv-1")
    monkeypatch.setattr(system_tools_module, "_workspace_tags", AsyncMock(return_value=_TAGS))
    _stub_api_404(monkeypatch)
    result = await apply_customer_tag.ainvoke({"name": "Cần nhân viên"})
    assert result["instruction"] == system_tools_module.HANDOFF_FAILED
    assert "validTags" not in result


async def test_live_404_when_tags_cannot_be_read_does_not_ask_for_a_retry(monkeypatch):
    _patch_runtime(monkeypatch, customer_id="cust-1", session_id="conv-1")
    monkeypatch.setattr(system_tools_module, "_workspace_tags", AsyncMock(return_value=None))
    _stub_api_404(monkeypatch)
    result = await apply_customer_tag.ainvoke({"name": "Handoff"})
    assert result["instruction"] == system_tools_module.HANDOFF_FAILED


async def test_test_chat_when_tags_cannot_be_read_does_not_ask_for_a_retry(monkeypatch):
    _patch_test_chat(monkeypatch, tags=None)
    result = await apply_customer_tag.ainvoke({"name": "Cần nhân viên"})
    assert result["instruction"] == system_tools_module.HANDOFF_FAILED


async def test_test_chat_matches_like_apps_api_and_keeps_accent_marks(monkeypatch):
    # apps/api strips emoji, not modifier symbols such as ^ or ´.
    _patch_test_chat(monkeypatch)
    result = await apply_customer_tag.ainvoke({"name": "VIP^"})
    assert "validTags" in result


async def test_valid_tags_list_handoff_tags_first_and_is_capped(monkeypatch):
    tags = [(f"tag-{i:02d}", False) for i in range(30)] + [("Cần nhân viên", True)]
    _patch_test_chat(monkeypatch, tags=tags)
    result = await apply_customer_tag.ainvoke({"name": "Handoff"})
    assert result["validTags"][0] == "Cần nhân viên"
    assert len(result["validTags"]) == 20


def test_missing_runtime_is_not_the_test_chat():
    # Outside an agent run: answer "no customer context", never a simulated success.
    assert system_tools_module._is_test_chat() is False


async def test_handoff_tag_that_did_not_hand_over_says_not_to_promise(monkeypatch):
    # apps/api found no conversation: the tag stuck, the handoff did not fire.
    _patch_runtime(monkeypatch, customer_id="cust-1", session_id="conv-1")
    _stub_api_client(
        monkeypatch, response={"ok": True, "triggeredHandoff": False, "triggersHandoff": True}
    )
    result = await apply_customer_tag.ainvoke({"name": "Cần nhân viên"})
    assert result["instruction"] == system_tools_module.HANDOFF_FAILED


async def test_plain_tag_gets_no_instruction(monkeypatch):
    _patch_runtime(monkeypatch, customer_id="cust-1", session_id="conv-1")
    _stub_api_client(
        monkeypatch, response={"ok": True, "triggeredHandoff": False, "triggersHandoff": False}
    )
    result = await apply_customer_tag.ainvoke({"name": "VIP"})
    assert "instruction" not in result


async def test_apply_customer_tag_api_error_does_not_claim_chat_unsupported(monkeypatch):
    _patch_runtime(monkeypatch, customer_id="cust-1", session_id="conv-1")
    _stub_api_client_failing(monkeypatch)
    result = await apply_customer_tag.ainvoke({"name": "Needs human"})
    assert result["error"] == "apps/api 503"
    assert "not available in this chat" not in result["instruction"]
    assert "Do not" in result["instruction"]


async def test_schedule_followup_api_error_does_not_claim_chat_unsupported(monkeypatch):
    _patch_followup_ctx(monkeypatch, {"conversation_id": "conv-1", "chatbot_id": "cb-1",
                                      "user_id": "u", "provider_id": "p", "customer_id": "c",
                                      "contact_point_id": "cp"})
    _stub_api_client_failing(monkeypatch)
    result = await schedule_followup.ainvoke(
        {"delay_minutes": 30, "prompt": "remind", "reason": "reminder"}
    )
    assert "not available in this chat" not in result["instruction"]
    assert "Do not promise" in result["instruction"]


# ─── Wall-clock follow-ups (#290) ────────────────────────────────────────────

_FOLLOWUP_CTX = {
    "conversation_id": "conv-1", "chatbot_id": "cb-1", "user_id": "psid-1",
    "provider_id": "acc-1", "customer_id": "cust-1", "contact_point_id": "cp-1",
}


async def test_schedule_followup_at_sends_local_time_without_delay(monkeypatch):
    _patch_followup_ctx(monkeypatch, _FOLLOWUP_CTX)
    calls = _stub_api_client_all(monkeypatch, post={"followupId": "f-1"})
    result = await schedule_followup.ainvoke(
        {"at": "2026-10-14T09:00", "prompt": "remind", "reason": "reminder"}
    )
    assert result == {"followupId": "f-1"}
    _, body = calls["post"][0]
    assert body["at"] == "2026-10-14T09:00"
    assert "delayMinutes" not in body


@pytest.mark.parametrize("args", [
    {},
    {"delay_minutes": 30, "at": "2026-10-14T09:00"},
])
async def test_schedule_followup_needs_exactly_one_of_delay_or_at(monkeypatch, args):
    _patch_followup_ctx(monkeypatch, _FOLLOWUP_CTX)
    calls = _stub_api_client_all(monkeypatch, post={"followupId": "f-1"})
    result = await schedule_followup.ainvoke(
        {"prompt": "remind", "reason": "reminder", **args}
    )
    assert "exactly one" in result["error"]
    assert calls["post"] == []


def _stub_api_client_rejecting(monkeypatch, status_code):
    class _Stub:
        async def post(self, path, json):
            raise system_tools_module.ApiClientError(
                f"POST failed: {status_code}", status_code=status_code
            )

    monkeypatch.setattr(
        system_tools_module.ApiClient, "get_instance", staticmethod(lambda: _Stub())
    )


async def test_schedule_followup_rejected_time_asks_model_to_pick_another(monkeypatch):
    _patch_followup_ctx(monkeypatch, _FOLLOWUP_CTX)
    _stub_api_client_rejecting(monkeypatch, 422)
    result = await schedule_followup.ainvoke(
        {"at": "2026-10-13T09:00", "prompt": "remind", "reason": "reminder"}
    )
    assert result["instruction"] == system_tools_module.FOLLOWUP_TIME_REJECTED


async def test_schedule_followup_cap_with_at_is_still_a_failure(monkeypatch):
    _patch_followup_ctx(monkeypatch, _FOLLOWUP_CTX)
    _stub_api_client_rejecting(monkeypatch, 400)
    result = await schedule_followup.ainvoke(
        {"at": "2026-10-14T09:00", "prompt": "remind", "reason": "reminder"}
    )
    assert result["instruction"] == system_tools_module.FOLLOWUP_FAILED


async def test_end_without_reply_cannot_fail_on_missing_reason():
    # apps/api treats the call as silence from the moment it starts, and
    # return_direct leaves the model no error to recover from.
    out = await system_tools_module.end_without_reply.ainvoke({})
    assert out == {"ok": True}


async def test_the_shared_agent_stops_at_end_without_reply():
    # A model that would write a line after the call never gets the step to.
    from langchain.agents import create_agent
    from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
    from langchain_core.messages import AIMessage, ToolMessage

    class _Model(GenericFakeChatModel):
        def bind_tools(self, tools, **kw):
            return self

    model = _Model(
        messages=iter(
            [
                AIMessage(
                    content="",
                    tool_calls=[
                        {"name": "end_without_reply", "args": {"reason": "ok"}, "id": "c1", "type": "tool_call"}
                    ],
                ),
                AIMessage(content="No reply needed."),
            ]
        )
    )
    agent = create_agent(model=model, tools=SYSTEM_TOOLS)
    result = await agent.ainvoke({"messages": [("user", "👍")]})

    assert isinstance(result["messages"][-1], ToolMessage)
    assert all(m.content != "No reply needed." for m in result["messages"])


# ─── set_marketing_permission ────────────────────────────────────────────────


def test_set_marketing_permission_is_a_system_tool():
    assert "set_marketing_permission" in {t.name for t in SYSTEM_TOOLS}


async def test_set_marketing_permission_errors_when_no_context(monkeypatch):
    monkeypatch.setattr(system_tools_module, "_get_customer_id", lambda: None)
    result = await set_marketing_permission.ainvoke(
        {"action": "ASKED", "reason": "order confirmed"}
    )
    assert result == {"error": "no customer context"}


async def test_set_marketing_permission_posts_action_reason_and_conversation(monkeypatch):
    _patch_runtime(monkeypatch, customer_id="cust-1", session_id="conv-1")
    calls = _stub_api_client(
        monkeypatch, response={"ok": True, "permission": "PAUSED"}
    )

    result = await set_marketing_permission.ainvoke(
        {"action": "paused", "reason": "busy until Tet", "pause_days": 60}
    )

    assert result == {"ok": True, "permission": "PAUSED"}
    assert calls == [
        (
            "/system/customers/cust-1/marketing/permission",
            {
                "action": "PAUSED",
                "reason": "busy until Tet",
                "conversationId": "conv-1",
                "pauseDays": 60,
            },
        )
    ]


async def test_set_marketing_permission_drops_an_out_of_range_pause(monkeypatch):
    # The API takes 1..365 days; anything else falls back to its default.
    _patch_runtime(monkeypatch, customer_id="cust-1")
    calls = _stub_api_client(monkeypatch, response={"ok": True})

    await set_marketing_permission.ainvoke(
        {"action": "PAUSED", "reason": "x" * 600, "pause_days": 0}
    )

    assert calls == [
        (
            "/system/customers/cust-1/marketing/permission",
            {"action": "PAUSED", "reason": "x" * 500},
        )
    ]


async def test_set_marketing_permission_refuses_an_unknown_action(monkeypatch):
    _patch_runtime(monkeypatch, customer_id="cust-1")
    calls = _stub_api_client(monkeypatch, response={"ok": True})

    result = await set_marketing_permission.ainvoke(
        {"action": "maybe", "reason": "x"}
    )

    assert "error" in result
    assert calls == []


# ─── Anonymous visitors become customers when they share something ───────────

CONV_ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b"


def _stub_api_client_by_path(monkeypatch, responses: dict[str, object]):
    calls: list[tuple[str, dict]] = []

    class _Stub:
        async def post(self, path: str, json: dict):
            calls.append((path, json))
            return responses.get(path, {"ok": True})

    monkeypatch.setattr(
        system_tools_module.ApiClient, "get_instance", staticmethod(lambda: _Stub())
    )
    return calls


async def test_update_customer_profile_creates_the_customer_for_an_anonymous_visitor(monkeypatch):
    _patch_runtime(monkeypatch, customer_id=None, session_id=CONV_ID)
    calls = _stub_api_client_by_path(
        monkeypatch,
        {f"/system/conversations/{CONV_ID}/customer": {"customerId": "cust-new"}},
    )

    result = await update_customer_profile.ainvoke({"phone": "0901234567"})

    assert result == {"ok": True}
    assert calls == [
        (f"/system/conversations/{CONV_ID}/customer", {}),
        ("/system/customers/cust-new/profile", {"phone": "0901234567"}),
    ]


async def test_set_customer_field_without_a_customer_after_asking_reports_no_context(monkeypatch):
    # At the plan's customer limit the API records no one.
    _patch_runtime(monkeypatch, customer_id=None, session_id=CONV_ID)
    calls = _stub_api_client_by_path(
        monkeypatch,
        {f"/system/conversations/{CONV_ID}/customer": {"customerId": None}},
    )

    result = await set_customer_field.ainvoke({"key": "address", "value": "Q1"})

    assert result == {"error": "no customer context"}
    assert len(calls) == 1


async def test_parallel_saving_tools_create_the_customer_once(monkeypatch):
    import asyncio

    state: dict[str, str | None] = {"customer_id": None}
    monkeypatch.setattr(system_tools_module, "_get_customer_id", lambda: state["customer_id"])
    monkeypatch.setattr(system_tools_module, "_get_session_id", lambda: CONV_ID)
    monkeypatch.setattr(
        system_tools_module,
        "_remember_customer_id",
        lambda cid: state.__setitem__("customer_id", cid),
    )
    ensure_calls = 0

    class _Stub:
        async def post(self, path: str, json: dict):
            nonlocal ensure_calls
            if path.endswith("/customer"):
                ensure_calls += 1
                await asyncio.sleep(0)
                return {"customerId": "cust-new"}
            return {"ok": True}

    monkeypatch.setattr(
        system_tools_module.ApiClient, "get_instance", staticmethod(lambda: _Stub())
    )

    await asyncio.gather(
        update_customer_profile.ainvoke({"phone": "0901234567"}),
        set_customer_field.ainvoke({"key": "address", "value": "Q1"}),
    )

    assert ensure_calls == 1


# ─── Orders: save_order ──────────────────────────────────────────────────────


def _patch_chatbot(monkeypatch, close_orders: str | None = None):
    profile = {"goals": ["take_orders"], **({"closeOrders": close_orders} if close_orders else {})}
    monkeypatch.setattr(
        system_tools_module,
        "_get_chatbot",
        lambda: SimpleNamespace(agent_profile=profile, primary_language="vi"),
    )


async def test_save_order_posts_the_order_with_quoted_prices_for_the_conversation(monkeypatch):
    _patch_runtime(monkeypatch, customer_id="cust-1", session_id=CONV_ID)
    _patch_chatbot(monkeypatch)
    calls = _stub_api_client(
        monkeypatch,
        response={"data": {"code": "DH-0001", "status": "PENDING", "needsReview": False}},
    )

    result = await system_tools_module.save_order.ainvoke(
        {
            "items": [
                {"name": "Kem chống nắng SPF50", "quantity": 2, "unit_price": 150000},
                {"name": "Túi quà"},
            ],
            "phone": "0901234567",
            "address": "12 Lê Lợi, Q1",
        }
    )

    assert result == {"saved": True, "code": "DH-0001", "status": "waits_for_staff"}
    assert calls == [
        (
            "/system/customers/cust-1/orders",
            {
                "items": [
                    {"name": "Kem chống nắng SPF50", "quantity": 2, "unitPrice": 150000},
                    {"name": "Túi quà", "quantity": 1},
                ],
                "close": False,
                "unsure": False,
                "phone": "0901234567",
                "address": "12 Lê Lợi, Q1",
                "language": "vi",
                "conversationId": CONV_ID,
            },
        )
    ]


async def test_save_order_closes_only_when_the_owner_chose_it(monkeypatch):
    _patch_runtime(monkeypatch, customer_id="cust-1", session_id=CONV_ID)
    _patch_chatbot(monkeypatch, close_orders="self")
    calls = _stub_api_client(
        monkeypatch,
        response={"data": {"code": "DH-0002", "status": "CONFIRMED", "needsReview": False}},
    )

    result = await system_tools_module.save_order.ainvoke(
        {"items": [{"name": "Serum", "unit_price": 250000}], "replace_code": "DH-0001"}
    )

    assert result == {"saved": True, "code": "DH-0002", "status": "confirmed"}
    assert calls[0][1]["close"] is True
    assert calls[0][1]["replaceCode"] == "DH-0001"


async def test_save_order_reports_an_order_that_waits_for_a_check(monkeypatch):
    _patch_runtime(monkeypatch, customer_id="cust-1", session_id=CONV_ID)
    _patch_chatbot(monkeypatch, close_orders="self")
    _stub_api_client(
        monkeypatch,
        response={"data": {"code": "DH-0003", "status": "PENDING", "needsReview": True}},
    )

    result = await system_tools_module.save_order.ainvoke(
        {"items": [{"name": "Gội đầu dưỡng sinh"}], "unsure": True}
    )

    assert result["status"] == "waits_for_check"


async def test_save_order_failure_tells_the_model_the_order_is_not_placed(monkeypatch):
    _patch_runtime(monkeypatch, customer_id="cust-1")
    _patch_chatbot(monkeypatch)

    class _Failing:
        async def post(self, path, json):
            raise system_tools_module.ApiClientError("boom", status_code=404)

    monkeypatch.setattr(
        system_tools_module.ApiClient, "get_instance", staticmethod(lambda: _Failing())
    )
    result = await system_tools_module.save_order.ainvoke({"items": [{"name": "Serum"}]})
    assert "not placed" in result["instruction"]
    assert "never tell the customer the order is confirmed" in result["instruction"]


async def test_save_order_creates_the_customer_for_an_anonymous_visitor(monkeypatch):
    _patch_runtime(monkeypatch, customer_id=None, session_id=CONV_ID)
    _patch_chatbot(monkeypatch)
    calls = _stub_api_client_by_path(
        monkeypatch,
        {
            f"/system/conversations/{CONV_ID}/customer": {"customerId": "cust-new"},
            "/system/customers/cust-new/orders": {"data": {"code": "DH-0004", "status": "PENDING"}},
        },
    )

    result = await system_tools_module.save_order.ainvoke({"items": [{"name": "Serum"}]})

    assert result["code"] == "DH-0004"
    assert calls[1][0] == "/system/customers/cust-new/orders"


@pytest.mark.parametrize(
    ("close_orders", "items", "status"),
    [
        ("self", [{"name": "Serum", "unit_price": 250000}], "confirmed"),
        (None, [{"name": "Serum", "unit_price": 250000}], "waits_for_staff"),
        ("self", [{"name": "Gội đầu dưỡng sinh"}], "waits_for_check"),
    ],
)
async def test_save_order_in_test_chat_answers_like_a_live_chat_without_saving(
    monkeypatch, close_orders, items, status
):
    _patch_runtime(monkeypatch, customer_id=None, session_id=None)
    monkeypatch.setattr(system_tools_module, "_is_test_chat", lambda: True)
    _patch_chatbot(monkeypatch, close_orders=close_orders)
    calls = _stub_api_client(monkeypatch, response={})

    result = await system_tools_module.save_order.ainvoke({"items": items})

    assert result == {"saved": True, "preview": True, "code": "DH-0000", "status": status}
    assert calls == []


async def test_save_order_refused_body_asks_the_model_to_fix_the_call(monkeypatch):
    _patch_runtime(monkeypatch, customer_id="cust-1")
    _patch_chatbot(monkeypatch)

    class _Refusing:
        async def post(self, path, json):
            raise system_tools_module.ApiClientError("bad", status_code=400)

    monkeypatch.setattr(
        system_tools_module.ApiClient, "get_instance", staticmethod(lambda: _Refusing())
    )
    result = await system_tools_module.save_order.ainvoke({"items": [{"name": "Serum"}]})
    assert "Fix the call and save it again" in result["instruction"]
    assert "do not hand over" in result["instruction"]


def test_save_order_schema_mirrors_the_api_bounds():
    schema = system_tools_module.save_order.args_schema.model_json_schema()
    props = schema["properties"]
    assert (props["items"]["minItems"], props["items"]["maxItems"]) == (1, 50)
    line = schema["$defs"]["OrderLine"]["properties"]["name"]
    assert (line["minLength"], line["maxLength"]) == (1, 255)
    assert props["note"]["anyOf"][0]["maxLength"] == 1000
