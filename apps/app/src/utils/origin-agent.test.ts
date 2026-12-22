import { afterEach, describe, expect, it } from "vitest";
import {
  COMPOSIO_RETURN_TO_KEY,
  rememberReturnTo,
  safeReturnTo,
} from "./origin-agent";

describe("safeReturnTo", () => {
  it("keeps a path inside the app", () => {
    expect(safeReturnTo("/onboard/orders?workspace=lumi&mode=system")).toBe(
      "/onboard/orders?workspace=lumi&mode=system",
    );
  });

  it.each([
    null,
    "",
    "onboard/orders",
    "https://evil.example/",
    "//evil.example",
    "/\\evil.example",
    "/\\\\evil.example/x",
  ])("refuses %j", (value) => {
    expect(safeReturnTo(value)).toBeUndefined();
  });
});

describe("rememberReturnTo", () => {
  afterEach(() => sessionStorage.clear());

  it("forgets a value left by an earlier install", () => {
    rememberReturnTo("/onboard/orders?workspace=lumi");
    rememberReturnTo(undefined);

    expect(sessionStorage.getItem(COMPOSIO_RETURN_TO_KEY)).toBeNull();
  });

  it("keeps where the install came from", () => {
    rememberReturnTo("/onboard/orders?workspace=lumi");

    expect(sessionStorage.getItem(COMPOSIO_RETURN_TO_KEY)).toBe(
      "/onboard/orders?workspace=lumi",
    );
  });
});
