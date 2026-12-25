import type { CustomerArrivalGetResponseDto } from "@/hooks/api/customer-arrivals";
import type { MessageGetResponseDto } from "@/hooks/api/conversations";
import { describe, expect, it } from "vitest";
import { arrivalsByMessage } from "./arrival-placement";

const message = (id: string, dateSent: string) =>
  ({ id, dateSent }) as MessageGetResponseDto;

const arrival = (
  overrides: Partial<CustomerArrivalGetResponseDto>,
): CustomerArrivalGetResponseDto => ({
  id: crypto.randomUUID(),
  kind: "AD",
  key: "6045",
  label: null,
  detail: {},
  conversationId: "conv-1",
  accountId: "acc-1",
  messageId: null,
  createdAt: "2026-12-24T09:00:00Z",
  ...overrides,
});

const messages = [
  message("m-1", "2026-12-24T08:00:00Z"),
  message("m-2", "2026-12-24T09:00:05Z"),
  message("m-3", "2026-12-24T10:00:00Z"),
];

describe("arrivalsByMessage", () => {
  it("puts the card above the message that carried the signal", () => {
    const ad = arrival({ messageId: "m-3" });

    expect(arrivalsByMessage([ad], messages).get("m-3")).toEqual([ad]);
  });

  it("puts a signal with no message above the next message", () => {
    const ad = arrival({ messageId: null });

    expect(arrivalsByMessage([ad], messages).get("m-2")).toEqual([ad]);
  });

  it("waits for an older message that is not loaded yet", () => {
    const ad = arrival({ messageId: "m-0" });

    expect(arrivalsByMessage([ad], messages).size).toBe(0);
  });

  it("gives Nhắn thẳng no card", () => {
    const direct = arrival({ kind: "DIRECT", messageId: "m-1" });

    expect(arrivalsByMessage([direct], messages).size).toBe(0);
  });
});
