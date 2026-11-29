import "@/i18n";
import type { CustomerMergeSuggestionGetResponseDto } from "@/hooks/api/customer-merge-suggestions";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  pendingIds: new Set<string>(),
  suggestions: [] as unknown[],
  listQuery: vi.fn(),
  dismiss: vi.fn(),
}));

vi.mock("@/hooks/api/customer-merge-suggestions", () => ({
  usePendingMergeCustomerIds: () => ({ customerIds: api.pendingIds }),
  useCustomerMergeSuggestionList: (query: unknown, options: unknown) => {
    api.listQuery(query, options);

    return { suggestions: api.suggestions, totalData: api.suggestions.length };
  },
  useDismissMerge: () => ({ mutateAsync: api.dismiss, isPending: false }),
}));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "ws" }),
}));

import { MergeNotice } from "./merge-notice";

const pair: CustomerMergeSuggestionGetResponseDto = {
  id: "sugg-1",
  status: "PENDING",
  matchField: "phone",
  matchValue: "0912055731",
  customerA: { id: "cust-A", name: "Nguyễn Thu Hà", createdAt: "" },
  customerB: {
    id: "cust-B",
    name: "Thu Hà",
    createdAt: "",
    conversationCount: 1,
    channels: ["ZALO_PAGE"],
  },
  createdAt: "",
};

const renderNotice = () =>
  render(
    <MemoryRouter initialEntries={["/ws/conversations/conv-1"]}>
      <MergeNotice customerId="cust-A" />
    </MemoryRouter>,
  );

describe("MergeNotice", () => {
  beforeEach(() => {
    api.pendingIds = new Set(["cust-A", "cust-B"]);
    api.suggestions = [pair];
    api.listQuery.mockReset();
    api.dismiss.mockReset().mockResolvedValue(undefined);
  });

  it("shows the other profile and links to the review, coming back here", () => {
    renderNotice();

    expect(
      screen.getByText("May be a duplicate of 1 profile"),
    ).toBeInTheDocument();
    expect(screen.getByText("Thu Hà")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Review and merge" }),
    ).toHaveAttribute("href", "/ws/customers/suggestions/sugg-1");
    expect(api.listQuery).toHaveBeenCalledWith(
      { status: "PENDING", customerId: "cust-A", perPage: 1 },
      { enabled: true },
    );
  });

  it("dismisses the pair", () => {
    renderNotice();

    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(api.dismiss).toHaveBeenCalledWith("sugg-1");
  });

  it("stays hidden and asks for nothing when the customer has no pending pair", () => {
    api.pendingIds = new Set();
    api.suggestions = [];

    const { container } = renderNotice();

    expect(container).toBeEmptyDOMElement();
    expect(api.listQuery).toHaveBeenCalledWith(expect.anything(), {
      enabled: false,
    });
  });
});
