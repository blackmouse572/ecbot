import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MessageGetResponseDto } from "@repo/client";
import { applyBotToolCall } from "./apply-bot-tool-call";
import { useBotToolSync } from "./use-bot-tool-sync";

vi.mock("./apply-bot-tool-call", () => ({ applyBotToolCall: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}) }));

const apply = vi.mocked(applyBotToolCall);

const bot = (id: string, at: string, calls: string[]) =>
  ({
    id,
    authorType: "BOT",
    dateSent: at,
    toolCalls: calls.map((invocationId) => ({
      invocationId,
      toolName: "apply_customer_tag",
      args: {},
      status: "success",
    })),
  }) as unknown as MessageGetResponseDto;

type Props = { id: string; messages: MessageGetResponseDto[]; ready: boolean };

const setup = (initial: Props) =>
  renderHook(
    (p: Props) => useBotToolSync(p.id, "cust-1", p.messages, p.ready),
    { initialProps: initial },
  );

describe("useBotToolSync", () => {
  beforeEach(() => apply.mockClear());

  it("leaves the calls already on screen when the chat opens alone", () => {
    const old = bot("m1", "2026-12-11T01:00:00Z", ["i1"]);
    const { rerender } = setup({ id: "c1", messages: [], ready: false });
    rerender({ id: "c1", messages: [old], ready: true });

    expect(apply).not.toHaveBeenCalled();
  });

  it("applies a call the poll brings in once", () => {
    const old = bot("m1", "2026-12-11T01:00:00Z", ["i1"]);
    const fresh = bot("m2", "2026-12-11T01:05:00Z", ["i2"]);
    const { rerender } = setup({ id: "c1", messages: [old], ready: true });
    rerender({ id: "c1", messages: [old, fresh], ready: true });
    rerender({ id: "c1", messages: [old, fresh], ready: true });

    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply.mock.calls[0][1].invocationId).toBe("i2");
    expect(apply.mock.calls[0][2]).toEqual({
      conversationId: "c1",
      customerId: "cust-1",
    });
  });

  it("ignores calls on older pages loaded later", () => {
    const now = bot("m2", "2026-12-11T01:05:00Z", ["i2"]);
    const older = bot("m0", "2026-12-10T01:00:00Z", ["i0"]);
    const { rerender } = setup({ id: "c1", messages: [now], ready: true });
    rerender({ id: "c1", messages: [older, now], ready: true });

    expect(apply).not.toHaveBeenCalled();
  });

  it("applies a call first shown under an older reply once it moves to the new one", () => {
    const old = bot("m1", "2026-12-11T01:00:00Z", ["i1"]);
    const older = bot("m0", "2026-12-10T01:00:00Z", ["i2"]);
    const fresh = bot("m2", "2026-12-11T01:05:00Z", ["i2"]);
    const { rerender } = setup({ id: "c1", messages: [old], ready: true });
    rerender({ id: "c1", messages: [older, old], ready: true });
    rerender({ id: "c1", messages: [old, fresh], ready: true });

    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply.mock.calls[0][1].invocationId).toBe("i2");
  });

  it("starts over when another chat opens", () => {
    const a = bot("m1", "2026-12-11T01:00:00Z", ["i1"]);
    const b = bot("m9", "2026-12-11T02:00:00Z", ["i9"]);
    const { rerender } = setup({ id: "c1", messages: [a], ready: true });
    rerender({ id: "c2", messages: [b], ready: true });

    expect(apply).not.toHaveBeenCalled();
  });
});
