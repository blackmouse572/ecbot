import { describe, expect, it } from "vitest";
import type { AudienceConditionFormData } from "../schemas";
import {
  audienceOf,
  pagesOf,
  messagesOf,
  withPages,
  withPick,
  withoutCardRows,
} from "./utils";

const stage: AudienceConditionFormData = {
  field: "STAGE",
  operator: "IN",
  values: ["ASKED_PRICE"],
};

const days: AudienceConditionFormData = {
  field: "LAST_MESSAGE",
  operator: "WITHIN_DAYS",
  values: [],
  number: 14,
};

const ordered: AudienceConditionFormData = {
  field: "ORDERED_AFTER_PRICE",
  operator: "NO",
  values: [],
};

const channel: AudienceConditionFormData = {
  field: "CHANNEL",
  operator: "IN",
  values: ["FACEBOOK_PAGE"],
};

describe("audienceOf", () => {
  it("sends each row with only what its operator reads", () => {
    expect(audienceOf("ALL", [stage, days, ordered])).toEqual({
      match: "ALL",
      conditions: [
        { field: "STAGE", operator: "IN", values: ["ASKED_PRICE"] },
        { field: "LAST_MESSAGE", operator: "WITHIN_DAYS", number: 14 },
        { field: "ORDERED_AFTER_PRICE", operator: "NO" },
      ],
    });
  });

  it("leaves out rows the shop has not filled in yet", () => {
    const blank = { ...stage, values: [] };
    const noDays = { ...days, number: undefined };

    expect(audienceOf("ANY", [blank, noDays, ordered]).conditions).toEqual([
      { field: "ORDERED_AFTER_PRICE", operator: "NO" },
    ]);
  });

  it("leaves out rows the API would refuse", () => {
    const noOperator = { ...stage, operator: "" as "IN" };
    const wrongOperator = { ...stage, operator: "AT_LEAST" as const };
    const tooOld = { ...days, number: 4000 };
    const negative = { ...days, number: -1 };
    const today = { ...days, number: 0 };

    expect(
      audienceOf("ALL", [noOperator, wrongOperator, tooOld, negative, today])
        .conditions,
    ).toEqual([]);
  });
});

describe("page ticks", () => {
  const all = ["p-fb", "p-zalo", "p-tg"];

  const page = {
    field: "PAGE" as const,
    operator: "IN" as const,
    values: ["p-fb"],
  };

  it("reads every page as ticked when no trang row is set", () => {
    expect(pagesOf([stage], all)).toEqual(all);
  });

  it("keeps a trang row of the ticked pages while some are off", () => {
    const next = withPages([stage], ["p-fb", "p-zalo"], all);

    expect(next).toEqual([
      stage,
      { field: "PAGE", operator: "IN", values: ["p-fb", "p-zalo"] },
    ]);
    expect(pagesOf(next, all)).toEqual(["p-fb", "p-zalo"]);
  });

  it("drops the trang row once every page is ticked again", () => {
    expect(withPages([stage, page], all, all)).toEqual([stage]);
  });

  it("drops a Kênh row a saved audience still carries", () => {
    expect(withPages([channel, stage], all, all)).toEqual([stage]);
  });

  it("leaves out the rows the card ticks in, a Kênh row too", () => {
    expect(withoutCardRows([channel, page, stage])).toEqual([stage]);
  });

  it("adds unticked customers only when there are some", () => {
    const audience = { match: "ALL" as const, conditions: [] };

    expect(withPick(audience, { excluded: [], only: null })).toBe(audience);
    expect(withPick(audience, { excluded: ["c1"], only: null })).toEqual({
      ...audience,
      excludedCustomerIds: ["c1"],
    });
  });

  it("after unticking everyone, sends only who was ticked again", () => {
    const audience = { match: "ALL" as const, conditions: [] };

    expect(withPick(audience, { excluded: [], only: [] })).toEqual({
      ...audience,
      onlyCustomerIds: [],
    });
    expect(withPick(audience, { excluded: [], only: ["c2"] })).toEqual({
      ...audience,
      onlyCustomerIds: ["c2"],
    });
  });

  it("sends Tin 1 as the text and the rest as follow-ups, buttons by kind", () => {
    expect(
      messagesOf([
        {
          text: "Tin 1",
          buttons: [
            { label: "Nhận mã", kind: "REPLY", value: "Mã LUMI10" },
            { label: "Xem", kind: "URL", value: "https://lumi.vn" },
          ],
        },
        { text: "Tin 2", buttons: [] },
      ]),
    ).toEqual({
      text: "Tin 1",
      buttons: [
        { label: "Nhận mã", reply: "Mã LUMI10" },
        { label: "Xem", url: "https://lumi.vn" },
      ],
      followUps: [{ text: "Tin 2" }],
    });
    expect(messagesOf([{ text: "Chỉ một tin", buttons: [] }])).toEqual({
      text: "Chỉ một tin",
    });
  });
});
