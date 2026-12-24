import "@/i18n";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const owner = vi.hoisted(() => ({ isOwner: true }));
const roles = vi.hoisted(() => ({
  useWorkspaceRoles: vi.fn((_query?: unknown, _options?: unknown) => ({
    roles: [
      { id: "r1", name: "Sales", type: "WORKSPACE_MEMBER", isActive: true },
    ],
  })),
}));

vi.mock("@/hooks/use-is-workspace-owner", () => ({
  useIsWorkspaceOwner: () => owner,
}));
vi.mock("@/hooks/api/workspace-roles", () => roles);

import { useMemberTableFilters } from "./use-member-table-filters";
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

describe("useMemberTableFilters", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    owner.isOwner = true;
  });

  it("offers the owner a Vai trò filter with the shop's roles", () => {
    const { result } = renderHook(() => useMemberTableFilters());

    expect(result.current).toHaveLength(1);
    expect(result.current[0]).toMatchObject({ key: "role" });
    expect(roles.useWorkspaceRoles).toHaveBeenCalledWith(expect.anything(), {
      enabled: true,
    });
  });

  // The role list is owner-only in the API: a member would get an error and
  // an empty filter.
  it("asks for no roles and shows no filter to a member", () => {
    owner.isOwner = false;

    const { result } = renderHook(() => useMemberTableFilters());

    expect(result.current).toEqual([]);
    expect(roles.useWorkspaceRoles).toHaveBeenCalledWith(expect.anything(), {
      enabled: false,
    });
  });
});
