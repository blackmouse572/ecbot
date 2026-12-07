import { describe, expect, it } from "vitest";
import { flattenMessagePages } from "./flatten-message-pages";

const page = (...ids: string[]) => ({ data: ids.map((id) => ({ id })) });

describe("flattenMessagePages", () => {
  it("lists older pages above newer ones", () => {
    expect(
      flattenMessagePages([page("c", "d"), page("a", "b")]).map((m) => m.id),
    ).toEqual(["a", "b", "c", "d"]);
  });

  it("shows a message repeated by a shifted older page once, from the newer page", () => {
    const newer = page("b", "c", "d");
    const older = page("a", "b");

    const flat = flattenMessagePages([newer, older]);

    expect(flat.map((m) => m.id)).toEqual(["a", "b", "c", "d"]);
    expect(flat[1]).toBe(newer.data[0]);
  });

  it("returns nothing before the first page loads", () => {
    expect(flattenMessagePages(undefined)).toEqual([]);
  });
});
