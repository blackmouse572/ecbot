import { describe, expect, it } from "vitest";
import type { MarketingOverviewFunnelDto } from "@/hooks/api/marketing-overview";
import { JOURNEY_STAGES, MARKETING_SEND_NAME_MAX } from "./constants";
import {
  copyNameOf,
  customersAtStage,
  funnelSeries,
  rate,
  sendState,
  sendStatus,
} from "./utils";

const row = (
  platform: MarketingOverviewFunnelDto["platform"],
  counts: number[],
): MarketingOverviewFunnelDto => ({
  platform,
  // The API sends stages in order; reversed to prove the lookup is by key.
  stages: JOURNEY_STAGES.map((stage, i) => ({
    stage,
    count: counts[i],
  })).reverse(),
});

describe("funnelSeries", () => {
  it("adds a page and an account of one platform into one channel, in the catalog's order", () => {
    const series = funnelSeries(
      [
        row("ZALO_PAGE", [4, 2, 1, 0, 0]),
        row("FACEBOOK_PAGE", [10, 6, 3, 2, 1]),
        row("FACEBOOK_ACCOUNT", [5, 1, 1, 1, 0]),
      ],
      JOURNEY_STAGES,
    );

    expect(series.map((s) => [s.channel.key, s.counts])).toEqual([
      ["facebook", [15, 7, 4, 3, 1]],
      ["zalo", [4, 2, 1, 0, 0]],
    ]);
  });

  it("leaves out channels nobody came from", () => {
    expect(funnelSeries([], ["NEW"])).toEqual([]);
  });
});

describe("customersAtStage", () => {
  it("filters by stage, or by Lâu không nhắn", () => {
    expect(customersAtStage("lumi", "ASKED_PRICE")).toBe(
      "/lumi/customers?stage=ASKED_PRICE",
    );
    expect(customersAtStage("lumi", "DORMANT")).toBe(
      "/lumi/customers?dormant=true",
    );
  });
});

describe("sendStatus", () => {
  it("names a send by how it goes out and whether it still does", () => {
    expect(sendStatus({ mode: "ONCE", active: true })).toBe("ONCE");
    expect(sendStatus({ mode: "AUTO", active: true })).toBe("ACTIVE");
    expect(sendStatus({ mode: "AUTO", active: false })).toBe("OFF");
  });
});

describe("sendState", () => {
  const once = (stats: {
    queued: number;
    failed: number;
    inProgress: number;
  }) => sendState({ mode: "ONCE", active: true, stats });

  it("is sending while offers wait or customers are still in the steps", () => {
    expect(once({ queued: 2, failed: 0, inProgress: 0 })).toBe("SENDING");
    // Between Tin 1 and Tin 2 nothing is queued.
    expect(once({ queued: 0, failed: 0, inProgress: 3 })).toBe("SENDING");
  });

  it("is done once nobody waits, failed when some offers failed", () => {
    expect(once({ queued: 0, failed: 0, inProgress: 0 })).toBe("DONE");
    expect(once({ queued: 0, failed: 1, inProgress: 0 })).toBe("FAILED");
  });
});

describe("rate", () => {
  it("is the part over the whole, and 0 with nothing sent", () => {
    expect(rate(1, 4)).toBe(0.25);
    expect(rate(3, 0)).toBe(0);
  });
});

describe("copyNameOf", () => {
  const format = (name: string) => `${name} (bản sao)`;

  it("adds the copy's part to the name", () => {
    expect(copyNameOf("Giảm 10%", format)).toBe("Giảm 10% (bản sao)");
  });

  it("cuts a long name so the copy's part stays within the cap", () => {
    const name = copyNameOf("x".repeat(MARKETING_SEND_NAME_MAX), format);

    expect(name.length).toBe(MARKETING_SEND_NAME_MAX);
    expect(name.endsWith(" (bản sao)")).toBe(true);
  });
});
