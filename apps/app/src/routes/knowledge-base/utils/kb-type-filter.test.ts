import { describe, expect, it } from "vitest";
import { kbTypeFilter } from "./kb-type-filter";

describe("kbTypeFilter", () => {
  it("finds images when filtering on files", () => {
    expect(kbTypeFilter(["FILE", "URL"])).toEqual(["FILE", "URL", "MEDIA"]);
  });

  it("leaves other filters as they are", () => {
    expect(kbTypeFilter(["TEXT"])).toEqual(["TEXT"]);
    expect(kbTypeFilter([])).toEqual([]);
  });
});
