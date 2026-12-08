import { describe, expect, it } from "vitest";
import { followupTab } from "./followup-tab";

describe("followupTab", () => {
  it("finds the tab the link names", () => {
    expect(followupTab("sent").status).toBe("COMPLETED");
  });

  it("falls back to Sắp gửi", () => {
    expect(followupTab(null).key).toBe("upcoming");
    expect(followupTab("nope").key).toBe("upcoming");
  });
});
