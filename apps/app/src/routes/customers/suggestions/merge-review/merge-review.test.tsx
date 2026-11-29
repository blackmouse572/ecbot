import "@/i18n";
import type { CustomerMergeSuggestionGetResponseDto } from "@/hooks/api/customer-merge-suggestions";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  suggestion: undefined as unknown,
  confirm: vi.fn(),
  dismiss: vi.fn(),
  unmerge: vi.fn(),
  handleSuccess: vi.fn(),
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");

  return { ...actual, toast };
});

vi.mock("@/hooks/api/customer-merge-suggestions", () => ({
  useCustomerMergeSuggestion: () => ({
    suggestion: api.suggestion,
    isPending: false,
    isError: false,
  }),
  useConfirmMerge: () => ({ mutateAsync: api.confirm, isPending: false }),
  useDismissMerge: () => ({ mutateAsync: api.dismiss, isPending: false }),
  useUnmergeCustomer: () => ({ mutateAsync: api.unmerge, isPending: false }),
}));

vi.mock("@/hooks/api/customer-tags", () => ({
  useCustomerTagList: () => ({
    tags: [
      { id: "t1", name: "Khách quen" },
      { id: "t2", name: "Khách sỉ" },
    ],
  }),
}));

vi.mock("@/components/modals", () => {
  const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>;

  return {
    useRouteModal: () => ({ handleSuccess: api.handleSuccess }),
    RouteFocusModal: Object.assign(Pass, {
      Header: Pass,
      Title: Pass,
      Description: Pass,
      Body: Pass,
      Footer: Pass,
      Close: Pass,
    }),
  };
});

import { MergeReview } from "./merge-review";

const pair = (): CustomerMergeSuggestionGetResponseDto => ({
  id: "sugg-1",
  status: "PENDING",
  matchField: "phone",
  matchValue: "0912055731",
  customerA: {
    id: "cust-A",
    name: "Nguyễn Thu Hà",
    phone: "0912055731",
    notes: "Da nhạy cảm",
    createdAt: "2026-11-01T00:00:00Z",
    conversationCount: 3,
    channels: ["FACEBOOK_PAGE"],
    orderCount: 2,
    orderTotal: 780000,
    tagIds: ["t1"],
  },
  customerB: {
    id: "cust-B",
    name: "Thu Hà",
    phone: "0912055731",
    email: "thuha@gmail.com",
    notes: "Lấy sỉ",
    createdAt: "2026-11-20T00:00:00Z",
    conversationCount: 1,
    channels: ["ZALO_PAGE"],
    tagIds: ["t2"],
    marketing: { permission: "STOPPED" } as A,
  },
  suggestedSurvivorId: "cust-A",
  createdAt: "2026-11-29T00:00:00Z",
});

const renderReview = () =>
  render(
    <MemoryRouter initialEntries={["/ws/customers/suggestions/sugg-1"]}>
      <Routes>
        <Route
          path="/:workspaceSlug/customers/suggestions/:suggestionId"
          element={<MergeReview />}
        />
      </Routes>
    </MemoryRouter>,
  );

describe("MergeReview", () => {
  beforeEach(() => {
    api.suggestion = pair();
    api.confirm.mockReset().mockResolvedValue({
      survivorId: "cust-A",
      loserId: "cust-B",
    });
    api.dismiss.mockReset().mockResolvedValue(undefined);
    api.unmerge.mockReset().mockResolvedValue({ suggestionId: "sugg-1" });
    api.handleSuccess.mockReset();
    toast.success.mockReset();
    toast.error.mockReset();
  });

  it("asks only about the name, keeps both notes, and says what the merged profile gets", () => {
    renderReview();

    expect(screen.getByText("1 difference")).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    // The phone is the same on both sides, so it is shown, not asked.
    expect(screen.getAllByText("0912055731").length).toBeGreaterThan(0);
    expect(screen.getByText("Da nhạy cảm")).toBeInTheDocument();
    expect(screen.getByText("Lấy sỉ")).toBeInTheDocument();
    expect(
      screen.getByText("4 conversations, 2 channel(s)"),
    ).toBeInTheDocument();
    expect(screen.getByText("2 tags")).toBeInTheDocument();
    expect(screen.getByText("Khách quen, Khách sỉ")).toBeInTheDocument();
    expect(screen.getByText("No offers")).toBeInTheDocument();
    expect(
      screen.getByText(/You can split them again from the customer panel/),
    ).toBeInTheDocument();
  });

  it("merges into the kept profile with the picked name and offers undo", async () => {
    renderReview();

    // The second box is the other profile's name.
    fireEvent.click(screen.getAllByRole("radio")[1]);
    fireEvent.click(screen.getByRole("button", { name: "Merge into Thu Hà" }));

    await waitFor(() => expect(api.handleSuccess).toHaveBeenCalled());
    expect(api.confirm).toHaveBeenCalledWith({
      survivorId: "cust-A",
      fieldResolutions: {
        name: "B",
        phone: "A",
        email: "B",
        notes: "BOTH",
      },
    });
    const [title, options] = toast.success.mock.calls[0];
    expect(title).toBe("Merged into Thu Hà");
    options.action.onClick();
    expect(api.unmerge).toHaveBeenCalled();
  });

  it("dismisses the suggestion with a quiet button", async () => {
    renderReview();

    fireEvent.click(screen.getByRole("button", { name: "Dismiss suggestion" }));

    await waitFor(() => expect(api.dismiss).toHaveBeenCalledWith("sugg-1"));
    expect(api.handleSuccess).toHaveBeenCalled();
  });

  it("says when nothing differs", () => {
    const p = pair();
    api.suggestion = {
      ...p,
      customerB: { ...p.customerB, name: p.customerA.name },
    };

    renderReview();

    expect(screen.getByText("Nothing differs")).toBeInTheDocument();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });
});
