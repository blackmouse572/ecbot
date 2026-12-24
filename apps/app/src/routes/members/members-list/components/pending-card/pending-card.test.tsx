import "@/i18n";
import {
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prompt = vi.hoisted(() => vi.fn(async () => true));
const pending = vi.hoisted(() => ({
  invitations: [] as unknown[],
  joinRequests: [] as unknown[],
  count: 0,
}));
const owner = vi.hoisted(() => ({ isOwner: true }));
const phone = vi.hoisted(() => ({ on: false }));
const lists = vi.hoisted(() => ({
  useInvitations: vi.fn((_query?: unknown, _options?: unknown) => ({
    invitations: [{ id: "i1" }],
  })),
  useJoinRequests: vi.fn((_options?: unknown) => ({
    joinRequests: [{ id: "q1" }],
  })),
}));
const api = vi.hoisted(() => ({
  updateRole: vi.fn(async () => undefined),
  revoke: vi.fn(async () => undefined),
  approve: vi.fn(async () => undefined),
  reject: vi.fn(async () => undefined),
}));

vi.mock("../../../hooks/use-pending-team", () => ({
  usePendingTeam: () => pending,
}));
vi.mock("@/hooks/use-is-workspace-owner", () => ({
  useIsWorkspaceOwner: () => owner,
}));
vi.mock("@/hooks/use-media-query", () => ({
  useMediaQuery: () => phone.on,
}));
vi.mock("@/hooks/api/invitations", () => ({
  useInvitations: lists.useInvitations,
  useUpdateInvitationRole: () => ({ mutateAsync: api.updateRole }),
  useRevokeInvitation: () => ({ mutateAsync: api.revoke }),
}));
vi.mock("@/hooks/api/join-requests", () => ({
  useJoinRequests: lists.useJoinRequests,
  useApproveJoinRequest: () => ({ mutateAsync: api.approve }),
  useRejectJoinRequest: () => ({ mutateAsync: api.reject }),
}));
vi.mock("../../../hooks/use-invitable-roles", () => ({
  useInvitableRoles: () => ({
    roles: [{ id: "r-sales", name: "Sales", type: "WORKSPACE_MEMBER" }],
  }),
}));
vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return { ...actual, usePrompt: () => prompt };
});
vi.mock("@repo/ui/common-components", async () => {
  const actual = await vi.importActual<
    typeof import("@repo/ui/common-components")
  >("@repo/ui/common-components");
  return {
    ...actual,
    ActionMenu: ({
      groups,
    }: {
      groups: { actions: { label: string; onClick: () => void }[] }[];
    }) => (
      <>
        {groups
          .flatMap((g) => g.actions)
          .map((a) => (
            <button key={a.label} onClick={a.onClick}>
              {a.label}
            </button>
          ))}
      </>
    ),
  };
});

import { PendingCard } from "./pending-card";

const invitation = {
  id: "i1",
  inviteeEmail: "lan@mail.com",
  role: "r-sales",
  status: "PENDING",
  invitationLink: "https://app.ecbot.dev/join/abc",
  createdAt: new Date(2026, 11, 21).toISOString(),
  expiresAt: new Date(2026, 11, 28).toISOString(),
};
const request = {
  id: "q1",
  status: "PENDING",
  reason: "Evening shift at the shop",
  createdAt: new Date(2026, 11, 22).toISOString(),
  requestFrom: { id: "u9", name: "Huy", email: "huy@mail.com" },
};

const renderCard = () =>
  render(
    <MemoryRouter>
      <PendingCard />
    </MemoryRouter>,
  );

describe("PendingCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    phone.on = false;
    Object.assign(pending, {
      invitations: [invitation],
      joinRequests: [request],
      count: 2,
    });
  });

  it("is left out when nobody is waiting", () => {
    Object.assign(pending, { invitations: [], joinRequests: [], count: 0 });
    renderCard();

    expect(screen.queryByText("Pending")).toBeNull();
  });

  it("counts invitations and join requests together", () => {
    renderCard();

    expect(screen.getByRole("heading", { name: /Pending/ })).toHaveTextContent(
      "Pending2",
    );
  });

  it("says when an invitation went out and when it runs out", () => {
    renderCard();

    expect(screen.getByText("lan@mail.com")).toBeInTheDocument();
    expect(
      screen.getByText(/^Invitation · sent .+, expires .+/),
    ).toBeInTheDocument();
  });

  it("copies the invite link, to send another way", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    renderCard();

    fireEvent.click(screen.getByRole("button", { name: "Copy invite link" }));

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("https://app.ecbot.dev/join/abc"),
    );
  });

  it("cancels an invitation from its menu", async () => {
    renderCard();

    fireEvent.click(screen.getByRole("button", { name: "Cancel invitation" }));

    await waitFor(() => expect(api.revoke).toHaveBeenCalledWith("i1"));
  });

  it("shows who asked to join, with their note, and approves them", async () => {
    renderCard();

    expect(screen.getByText("Huy")).toBeInTheDocument();
    expect(
      screen.getByText(/^huy@mail.com · asked to join/),
    ).toBeInTheDocument();
    expect(screen.getByText("Evening shift at the shop")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Approve" }));

    await waitFor(() => expect(api.approve).toHaveBeenCalledWith("q1"));
  });

  it("declines a join request once the owner confirms", async () => {
    renderCard();

    fireEvent.click(screen.getByRole("button", { name: "Decline" }));

    await waitFor(() => expect(api.reject).toHaveBeenCalledWith("q1"));
    expect(prompt).toHaveBeenCalledWith(
      expect.objectContaining({ variant: "danger", confirmText: "Decline" }),
    );
  });

  it("keeps a join request when the owner backs out", async () => {
    prompt.mockResolvedValueOnce(false);
    renderCard();

    fireEvent.click(screen.getByRole("button", { name: "Decline" }));

    await waitFor(() => expect(prompt).toHaveBeenCalled());
    expect(api.reject).not.toHaveBeenCalled();
  });

  it("names the invitation menu on a phone", () => {
    phone.on = true;
    renderCard();

    expect(
      screen.getByRole("button", {
        name: "Invitation options for lan@mail.com",
      }),
    ).toBeInTheDocument();
  });
});

// The card above gets the hook mocked; this is the real hook and its gate.
describe("usePendingTeam", () => {
  const realHook = async () =>
    (
      await vi.importActual<typeof import("../../../hooks/use-pending-team")>(
        "../../../hooks/use-pending-team",
      )
    ).usePendingTeam;

  beforeEach(() => {
    vi.clearAllMocks();
    owner.isOwner = true;
  });

  it("lists invitations and join requests for the owner, counted together", async () => {
    const usePendingTeam = await realHook();

    const { result } = renderHook(() => usePendingTeam());

    expect(lists.useInvitations).toHaveBeenCalledWith(expect.anything(), {
      enabled: true,
    });
    expect(lists.useJoinRequests).toHaveBeenCalledWith({ enabled: true });
    expect(result.current.count).toBe(2);
  });

  // Both lists are owner-only in the API, and a cached list must not show.
  it("asks for nothing and shows nobody to a member", async () => {
    owner.isOwner = false;
    const usePendingTeam = await realHook();

    const { result } = renderHook(() => usePendingTeam());

    expect(lists.useInvitations).toHaveBeenCalledWith(expect.anything(), {
      enabled: false,
    });
    expect(lists.useJoinRequests).toHaveBeenCalledWith({ enabled: false });
    expect(result.current).toEqual({
      invitations: [],
      joinRequests: [],
      count: 0,
    });
  });
});
