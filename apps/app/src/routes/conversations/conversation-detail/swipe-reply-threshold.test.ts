import { describe, expect, it } from "vitest";
import { passedReplyThreshold } from "./swipe-reply-threshold";

describe("passedReplyThreshold", () => {
  it("replies to a customer bubble dragged far enough right", () => {
    expect(passedReplyThreshold(60, "start")).toBe(true);
    expect(passedReplyThreshold(30, "start")).toBe(false);
    expect(passedReplyThreshold(-60, "start")).toBe(false);
  });

  it("replies to our bubble dragged far enough left", () => {
    expect(passedReplyThreshold(-60, "end")).toBe(true);
    expect(passedReplyThreshold(60, "end")).toBe(false);
  });
});
