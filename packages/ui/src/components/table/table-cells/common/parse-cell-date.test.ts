import { describe, expect, it } from "vitest";
import { parseCellDate } from "./parse-cell-date";

describe("parseCellDate", () => {
  it("parses an ISO string", () => {
    expect(parseCellDate("2026-12-06T13:55:00Z")?.toISOString()).toBe(
      "2026-12-06T13:55:00.000Z",
    );
  });

  it.each([null, undefined, "", "nonsense"])(
    "treats %j as no date",
    (value) => {
      expect(parseCellDate(value)).toBeUndefined();
    },
  );

  // An unset timestamp that reaches the client as 0 used to render as
  // "1 thg 1 năm 1970" (role and member detail).
  it.each([0, new Date(0), "1970-01-01T00:00:00.000Z"])(
    "treats the epoch %j as no date",
    (value) => {
      expect(parseCellDate(value as Date | string)).toBeUndefined();
    },
  );
});
