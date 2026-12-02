import type { MarketingSendGetResponseDto } from "@/hooks/api/marketing-sends";
import { describe, expect, it } from "vitest";
import { copyOf } from "./copy";
import { toStepDtos } from "./steps";

const send = (
  overrides: Partial<MarketingSendGetResponseDto> = {},
): MarketingSendGetResponseDto => ({
  id: "s1",
  name: "Nhắc khách hỏi giá",
  mode: "ONCE",
  active: true,
  text: "Chào {name}",
  imageUrl: null,
  buttons: [
    { label: "Nhận mã", reply: "Mã của bạn là LUMI10" },
    { label: "Xem", url: "https://lumi.vn/serum-c" },
  ],
  followUps: [{ text: "Tin 2", imageUrl: null }],
  steps: [
    { type: "SEND", message: 0 },
    { type: "WAIT", hours: 24 },
    { type: "IF_REPLIED", yes: [], no: [{ type: "SEND", message: 1 }] },
  ],
  stopOnOrder: false,
  stopOnReply: true,
  match: "ANY",
  conditions: [
    { field: "STAGE", operator: "IN", values: ["ASKED_PRICE"] },
    { field: "ORDERED_AFTER_PRICE", operator: "NO" },
  ],
  stats: {
    queued: 0,
    sent: 4,
    failed: 0,
    skipped: 0,
    replied: 0,
    ordered: 0,
    revenue: 0,
    optedOut: 0,
    lastSentAt: null,
  },
  createdAt: "2026-11-01T09:00:00.000Z",
  channels: [],
  notSent: [],
  ...overrides,
});

describe("copyOf", () => {
  it("fills the form with the send's audience, messages and steps", () => {
    const copy = copyOf(send(), "Nhắc khách hỏi giá (bản sao)");

    expect(copy).toMatchObject({
      match: "ANY",
      conditions: [
        { field: "STAGE", operator: "IN", values: ["ASKED_PRICE"] },
        { field: "ORDERED_AFTER_PRICE", operator: "NO", values: [] },
      ],
      messages: [
        {
          text: "Chào {name}",
          buttons: [
            { label: "Nhận mã", kind: "REPLY", value: "Mã của bạn là LUMI10" },
            { label: "Xem", kind: "URL", value: "https://lumi.vn/serum-c" },
          ],
        },
        { text: "Tin 2", buttons: [] },
      ],
      mode: "ONCE",
      stopOnOrder: false,
      stopOnReply: true,
      name: "Nhắc khách hỏi giá (bản sao)",
    });
    expect(toStepDtos(copy.steps)).toEqual(send().steps);
    // Each card needs its own key to move.
    const keys = [copy.steps[0].key, copy.steps[2].no?.[0].key];
    expect(new Set(keys).size).toBe(2);
  });

  it("starts from Tin 1 alone when the send has no steps", () => {
    const copy = copyOf(
      send({ steps: null, followUps: [], buttons: [] }),
      "Bản sao",
    );

    expect(toStepDtos(copy.steps)).toEqual([{ type: "SEND", message: 0 }]);
    expect(copy.messages).toEqual([{ text: "Chào {name}", buttons: [] }]);
  });

  it("caps the name at what the form takes", () => {
    const copy = copyOf(send(), "x".repeat(300));

    expect(copy.name.length).toBeLessThan(300);
  });
});
