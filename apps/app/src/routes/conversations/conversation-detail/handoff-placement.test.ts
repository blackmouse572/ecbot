import { describe, expect, it } from "vitest";
import { briefAnchorId, unansweredMessages } from "./handoff-placement";

const msg = (id: string, direction: string, minute: number) => ({
  id,
  direction,
  dateSent: `2026-12-14T13:${String(minute).padStart(2, "0")}:00.000Z`,
});

describe("briefAnchorId", () => {
  const messages = [
    msg("a", "INBOUND", 50),
    msg("b", "OUTBOUND", 58),
    msg("c", "INBOUND", 59),
  ];

  it("sits after the last message sent at or before the handover", () => {
    expect(briefAnchorId(messages, "2026-12-14T13:58:00.000Z")).toBe("b");
  });

  it("sits on top when the handover is older than every loaded message", () => {
    expect(briefAnchorId(messages, "2026-12-14T12:00:00.000Z")).toBe("");
  });
});

describe("unansweredMessages", () => {
  it("returns the customer messages after our last reply", () => {
    const messages = [
      msg("a", "INBOUND", 50),
      msg("b", "OUTBOUND", 58),
      msg("c", "INBOUND", 59),
      msg("d", "INBOUND", 59),
    ];

    expect(unansweredMessages(messages).map((m) => m.id)).toEqual(["c", "d"]);
  });

  it("still counts them after a reply that failed to send", () => {
    const messages = [
      msg("a", "INBOUND", 50),
      msg("b", "OUTBOUND", 58),
      msg("c", "INBOUND", 59),
      { ...msg("d", "OUTBOUND", 59), status: "FAILED" },
    ];

    expect(unansweredMessages(messages).map((m) => m.id)).toEqual(["c"]);
  });

  it("is empty once we replied last", () => {
    expect(
      unansweredMessages([msg("a", "INBOUND", 50), msg("b", "OUTBOUND", 58)]),
    ).toEqual([]);
  });
});
