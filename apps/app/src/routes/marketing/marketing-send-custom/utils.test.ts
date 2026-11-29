import { describe, expect, it } from "vitest";
import type { AudienceConditionFormData } from "../schemas";
import {
  audienceOf,
  channelsOf,
  messagesOf,
  withChannels,
  withPick,
  withoutChannels,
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

describe("channel ticks", () => {
  const all = ["FACEBOOK_PAGE", "ZALO_PAGE", "TELEGRAM_BOT"];

  it("reads every channel as ticked when no Kênh row is set", () => {
    expect(channelsOf([stage], all)).toEqual(all);
  });

  it("keeps a Kênh row of the ticked channels while some are off", () => {
    const next = withChannels([stage], ["FACEBOOK_PAGE", "ZALO_PAGE"], all);

    expect(next).toEqual([
      stage,
      {
        field: "CHANNEL",
        operator: "IN",
        values: ["FACEBOOK_PAGE", "ZALO_PAGE"],
      },
    ]);
    expect(channelsOf(next, all)).toEqual(["FACEBOOK_PAGE", "ZALO_PAGE"]);
  });

  it("drops the Kênh row once every channel is ticked again", () => {
    expect(withChannels([stage, channel], all, all)).toEqual([stage]);
    expect(withoutChannels([channel, stage])).toEqual([stage]);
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
