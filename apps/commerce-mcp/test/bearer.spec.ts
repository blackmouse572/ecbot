import { describe, expect, it } from "vitest";
import { open, seal } from "../src/bearer";

const KEY = "ab".repeat(32);
const grant = {
  provider: "sapo",
  credentials: { store: "moc", apiKey: "k", apiSecret: "s" },
};

describe("bearer", () => {
  it("opens what it sealed", async () => {
    expect(await open(await seal(grant, KEY), KEY)).toEqual(grant);
  });

  it("seals the same grant differently each time", async () => {
    expect(await seal(grant, KEY)).not.toBe(await seal(grant, KEY));
  });

  it("refuses a bearer sealed with another key", async () => {
    expect(await open(await seal(grant, KEY), "cd".repeat(32))).toBeUndefined();
  });

  it("refuses a changed or made-up bearer", async () => {
    const bearer = await seal(grant, KEY);
    const changed = bearer.slice(0, -2) + (bearer.endsWith("A") ? "BB" : "AA");
    expect(await open(changed, KEY)).toBeUndefined();
    expect(await open("not-a-bearer", KEY)).toBeUndefined();
  });
});
