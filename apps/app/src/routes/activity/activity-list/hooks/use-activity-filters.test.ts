import "@/i18n";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const owner = vi.hoisted(() => ({ isOwner: true }));

vi.mock("@/hooks/api", () => ({ useMe: () => ({ user: { id: "u-1" } }) }));
vi.mock("@/hooks/api/workspace-member", () => ({
  useWorkspaceMembers: () => ({
    members: [
      { user: { id: "u-1", name: "Jaden" } },
      { user: { id: "u-2", name: "Linh" } },
    ],
  }),
}));
vi.mock("@/hooks/use-is-workspace-owner", () => ({
  useIsWorkspaceOwner: () => ({ isOwner: owner.isOwner, isPending: false }),
}));

import { useActivityFilters } from "./use-activity-filters";

const filter = (key: string) =>
  renderHook(() => useActivityFilters()).result.current.find(
    (f) => f.key === key,
  );

describe("useActivityFilters", () => {
  beforeEach(() => {
    owner.isOwner = true;
  });

  it("lets the owner pick the bot, themselves or a teammate", () => {
    expect(filter("by")?.options?.map((o) => o.label)).toEqual([
      "Bot",
      "You",
      "Linh",
    ]);
  });

  // Review on #925: a member's log holds only their own rows, so every
  // other choice would always come back empty.
  it("leaves Người làm out for a member, who sees only their own rows", () => {
    owner.isOwner = false;

    expect(filter("by")).toBeUndefined();
    expect(filter("subject")).toBeDefined();
  });

  // Workspace rows (settings, joins, member removals) had no choice.
  it("offers Workspace in Loại", () => {
    expect(filter("subject")?.options?.map((o) => o.value)).toContain(
      "WORKSPACE",
    );
  });
});
