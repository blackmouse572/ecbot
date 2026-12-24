import { describe, expect, it } from "vitest";
import {
  MEMBER_TABLE_PARAMS,
  toMemberListQuery,
} from "./use-member-table-query";

describe("toMemberListQuery", () => {
  it("passes the role from the URL to the list", () => {
    expect(MEMBER_TABLE_PARAMS).toContain("role");
    expect(toMemberListQuery({ role: "r1" }, 20).searchParams).toMatchObject({
      role: "r1",
      page: 1,
      perPage: 20,
    });
  });

  it("sends no role when the URL has none", () => {
    expect(toMemberListQuery({}, 20).searchParams.role).toBeUndefined();
  });
});
