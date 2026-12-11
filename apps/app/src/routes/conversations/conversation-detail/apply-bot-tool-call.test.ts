import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it } from "vitest";
import { conversationQueryKeys } from "@/hooks/api/conversations";
import { customerMarketingQueryKeys } from "@/hooks/api/customer-marketing";
import { customerTagAssignmentQueryKeys } from "@/hooks/api/customer-tag-assignments";
import { customerTagQueryKeys } from "@/hooks/api/customer-tags";
import { customerQueryKeys } from "@/hooks/api/customers";
import { followupQueryKeys } from "@/hooks/api/followups";
import { orderQueryKeys } from "@/hooks/api/order-query-keys";
import type { ChatToolCall } from "@/types/chat-message";
import { applyBotToolCall } from "./apply-bot-tool-call";

const CONVERSATION = "conv-1";
const CUSTOMER = "cust-1";
const ctx = { conversationId: CONVERSATION, customerId: CUSTOMER };

const vip = {
  id: "tag-vip",
  name: "VIP",
  triggersHandoff: false,
  createdAt: "2026-12-01T00:00:00.000Z",
};
const staff = {
  ...vip,
  id: "tag-staff",
  name: "Cần nhân viên",
  triggersHandoff: true,
};

const call = (over: Partial<ChatToolCall>): ChatToolCall => ({
  invocationId: "inv-1",
  toolName: "apply_customer_tag",
  args: {},
  status: "success",
  ...over,
});

const isInvalid = (qc: QueryClient, key: readonly unknown[]) =>
  qc.getQueryState(key)?.isInvalidated ?? false;

describe("applyBotToolCall", () => {
  let qc: QueryClient;

  beforeEach(() => {
    qc = new QueryClient();
    qc.setQueryData(customerTagQueryKeys.list(), [vip, staff]);
    qc.setQueryData(customerTagAssignmentQueryKeys.byCustomer(CUSTOMER), []);
  });

  it("shows a tag the bot added at once, matched by name", () => {
    applyBotToolCall(qc, call({ kind: "tag", args: { name: " vip " } }), ctx);

    const rows = qc.getQueryData<{ tag: { id: string } }[]>(
      customerTagAssignmentQueryKeys.byCustomer(CUSTOMER),
    );
    expect(rows?.map((r) => r.tag.id)).toEqual(["tag-vip"]);
    expect(
      isInvalid(qc, customerTagAssignmentQueryKeys.byCustomer(CUSTOMER)),
    ).toBe(true);
  });

  it("does not add a tag twice", () => {
    qc.setQueryData(customerTagAssignmentQueryKeys.byCustomer(CUSTOMER), [
      { id: "a1", tag: vip, createdAt: vip.createdAt },
    ]);
    applyBotToolCall(qc, call({ kind: "tag", args: { name: "VIP" } }), ctx);

    expect(
      qc.getQueryData<unknown[]>(
        customerTagAssignmentQueryKeys.byCustomer(CUSTOMER),
      ),
    ).toHaveLength(1);
  });

  it("refreshes the conversation when the tag hands it to staff", () => {
    qc.setQueryData(conversationQueryKeys.detail(CONVERSATION), {});
    applyBotToolCall(
      qc,
      call({ kind: "tag", args: { name: "Cần nhân viên" } }),
      ctx,
    );

    expect(isInvalid(qc, conversationQueryKeys.detail(CONVERSATION))).toBe(
      true,
    );
  });

  it("drops a tag the bot removed at once", () => {
    qc.setQueryData(customerTagAssignmentQueryKeys.byCustomer(CUSTOMER), [
      { id: "a1", tag: vip, createdAt: vip.createdAt },
    ]);
    applyBotToolCall(
      qc,
      call({
        toolName: "remove_customer_tag",
        kind: "tag",
        args: { name: "vip" },
      }),
      ctx,
    );

    expect(
      qc.getQueryData(customerTagAssignmentQueryKeys.byCustomer(CUSTOMER)),
    ).toEqual([]);
  });

  it("drops a cancelled follow-up at once and refreshes follow-ups", () => {
    const key = followupQueryKeys.byConversation(CONVERSATION);
    qc.setQueryData(key, {
      data: [{ followupId: "f-a" }, { followupId: "f-b" }],
    });
    applyBotToolCall(
      qc,
      call({
        toolName: "cancel_followup",
        kind: "followup",
        args: { followup_id: "f-a" },
      }),
      ctx,
    );

    expect(
      qc.getQueryData<{ data: { followupId: string }[] }>(key)?.data,
    ).toEqual([{ followupId: "f-b" }]);
    expect(isInvalid(qc, key)).toBe(true);
  });

  it("refreshes follow-ups when the bot schedules one", () => {
    const key = followupQueryKeys.byConversation(CONVERSATION);
    qc.setQueryData(key, { data: [] });
    applyBotToolCall(
      qc,
      call({ toolName: "schedule_followup", kind: "followup" }),
      ctx,
    );

    expect(isInvalid(qc, key)).toBe(true);
  });

  it("shows the customer's new profile at once", () => {
    const key = customerQueryKeys.detail(CUSTOMER);
    qc.setQueryData(key, { id: CUSTOMER, name: null, phone: "1" });
    applyBotToolCall(
      qc,
      call({
        toolName: "update_customer_profile",
        kind: "customer",
        args: { name: "Lan", phone: null },
      }),
      ctx,
    );

    expect(qc.getQueryData(key)).toEqual({
      id: CUSTOMER,
      name: "Lan",
      phone: "1",
    });
    expect(isInvalid(qc, key)).toBe(true);
  });

  it("refreshes marketing consent when the bot changes it", () => {
    const key = customerMarketingQueryKeys.detail(CUSTOMER);
    qc.setQueryData(key, {});
    applyBotToolCall(
      qc,
      call({ toolName: "set_marketing_permission", kind: "customer" }),
      ctx,
    );

    expect(isInvalid(qc, key)).toBe(true);
  });

  it("refreshes the conversation when it had no customer yet", () => {
    qc.setQueryData(conversationQueryKeys.detail(CONVERSATION), {});
    applyBotToolCall(
      qc,
      call({ toolName: "update_customer_profile", kind: "customer" }),
      { conversationId: CONVERSATION, customerId: undefined },
    );

    expect(isInvalid(qc, conversationQueryKeys.detail(CONVERSATION))).toBe(
      true,
    );
  });

  it("refreshes orders when the bot notes one", () => {
    const key = orderQueryKeys.lists();
    qc.setQueryData([...key, "summary"], {});
    applyBotToolCall(qc, call({ toolName: "record_order" }), ctx);

    expect(isInvalid(qc, [...key, "summary"])).toBe(true);
  });

  it("ignores failed calls", () => {
    applyBotToolCall(
      qc,
      call({ kind: "tag", status: "error", args: { name: "VIP" } }),
      ctx,
    );

    expect(
      qc.getQueryData(customerTagAssignmentQueryKeys.byCustomer(CUSTOMER)),
    ).toEqual([]);
  });
});
