import type { CustomerMergeSuggestionGetResponseDto } from "@/hooks/api/customer-merge-suggestions";
import { describe, expect, it } from "vitest";
import {
  buildConfirmRequest,
  differingFields,
  mergedTotals,
  notesOf,
  survivorSideOf,
} from "./utils";

const pair = (
  overrides: Partial<CustomerMergeSuggestionGetResponseDto> = {},
): CustomerMergeSuggestionGetResponseDto => ({
  id: "sugg-1",
  status: "PENDING",
  matchField: "phone",
  matchValue: "0912055731",
  customerA: {
    id: "cust-A",
    name: "Nguyễn Thu Hà",
    phone: "0912055731",
    email: null,
    language: "vi",
    notes: "Da nhạy cảm",
    createdAt: "2026-11-01T00:00:00Z",
    conversationCount: 3,
    channels: ["FACEBOOK_PAGE"],
    orderCount: 2,
    orderTotal: 780000,
    tagIds: ["t1", "t2"],
    marketing: { permission: "GRANTED" } as A,
  },
  customerB: {
    id: "cust-B",
    name: "Thu Hà",
    phone: "0912055731",
    email: "thuha@gmail.com",
    language: "vi",
    notes: "Lấy sỉ",
    profileSummary: "Khách sỉ",
    createdAt: "2026-11-20T00:00:00Z",
    conversationCount: 1,
    channels: ["ZALO_PAGE"],
    orderCount: 0,
    orderTotal: 0,
    tagIds: ["t2", "t3"],
    marketing: { permission: "STOPPED" } as A,
  },
  suggestedSurvivorId: "cust-A",
  createdAt: "2026-11-29T00:00:00Z",
  ...overrides,
});

describe("differingFields", () => {
  it("asks only about fields both profiles fill in differently", () => {
    // Same phone and language, email only on one side: just the name differs.
    expect(differingFields(pair())).toEqual(["name"]);
  });

  it("is empty when nothing differs", () => {
    const p = pair();
    expect(
      differingFields(
        pair({ customerB: { ...p.customerB, name: "Nguyễn Thu Hà " } }),
      ),
    ).toEqual([]);
  });

  it("asks about two different AI summaries", () => {
    const p = pair();
    expect(
      differingFields(
        pair({ customerA: { ...p.customerA, profileSummary: "Khách lẻ" } }),
      ),
    ).toEqual(["name", "profileSummary"]);
  });
});

describe("survivorSideOf", () => {
  it("follows the API's pick", () => {
    expect(survivorSideOf(pair())).toBe("A");
    expect(survivorSideOf(pair({ suggestedSurvivorId: "cust-B" }))).toBe("B");
  });
});

describe("notesOf", () => {
  it("keeps both notes, survivor side first, and one copy of equal notes", () => {
    expect(notesOf(pair())).toEqual([
      { side: "A", value: "Da nhạy cảm" },
      { side: "B", value: "Lấy sỉ" },
    ]);
    const p = pair();
    expect(
      notesOf(pair({ customerB: { ...p.customerB, notes: "Da nhạy cảm" } })),
    ).toHaveLength(1);
  });

  it("lists the survivor's note first when the survivor is B", () => {
    expect(notesOf(pair({ suggestedSurvivorId: "cust-B" }))).toEqual([
      { side: "B", value: "Lấy sỉ" },
      { side: "A", value: "Da nhạy cảm" },
    ]);
  });
});

describe("buildConfirmRequest", () => {
  it("keeps the survivor, applies picks, fills the rest from whichever side has it, and keeps both notes", () => {
    expect(buildConfirmRequest(pair(), { name: "B" })).toEqual({
      survivorId: "cust-A",
      fieldResolutions: {
        name: "B",
        phone: "A",
        email: "B",
        language: "A",
        profileSummary: "B",
        notes: "BOTH",
      },
    });
  });

  it("takes the one note there is", () => {
    const p = pair();
    const body = buildConfirmRequest(
      pair({ customerA: { ...p.customerA, notes: null } }),
      {},
    );
    expect(body.fieldResolutions?.notes).toBe("B");
  });
});

describe("mergedTotals", () => {
  it("adds up history, unions channels and tags, and lets an opt-out win", () => {
    const totals = mergedTotals(pair());
    expect(totals).toMatchObject({
      conversations: 4,
      channels: ["FACEBOOK_PAGE", "ZALO_PAGE"],
      orders: 2,
      orderTotal: 780000,
      tagIds: ["t1", "t2", "t3"],
    });
    expect(totals.optedOutBy?.id).toBe("cust-B");
  });
});
