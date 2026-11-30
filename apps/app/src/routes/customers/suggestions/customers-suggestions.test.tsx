import { TooltipProvider } from "@medusajs/ui";
import { render as rtlRender, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// useDataTable reads useSearchParams internally, so every render must sit
// under a Router.
const render = (ui: ReactElement, path = "/") =>
  rtlRender(
    <MemoryRouter initialEntries={[path]}>
      <TooltipProvider>{ui}</TooltipProvider>
    </MemoryRouter>,
  );

// jsdom doesn't implement Element.scroll; the DataTable's pagination effect
// calls it on the scroll container after every page change.
if (!HTMLElement.prototype.scroll) {
  HTMLElement.prototype.scroll = () => {};
}

const dismissMutateAsync = vi.fn();

vi.mock("@/hooks/api/customer-merge-suggestions", () => ({
  useCustomerMergeSuggestionList: vi.fn(),
  useDismissMerge: vi.fn(() => ({
    mutateAsync: dismissMutateAsync,
    isPending: false,
  })),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { count?: number }) =>
      opts?.count !== undefined ? `${key}:${opts.count}` : key,
    i18n: { language: "vi" },
  }),
}));

vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return {
    ...actual,
    toast: { success: vi.fn(), error: vi.fn() },
  };
});

import {
  useCustomerMergeSuggestionList,
  type CustomerMergeSuggestionGetResponseDto,
} from "@/hooks/api/customer-merge-suggestions";
import { CustomersSuggestions } from "./customers-suggestions";

const useListMock = vi.mocked(useCustomerMergeSuggestionList);

const suggestion = (
  overrides: Partial<CustomerMergeSuggestionGetResponseDto> = {},
): CustomerMergeSuggestionGetResponseDto => ({
  id: "sugg-1",
  status: "PENDING",
  matchField: "phone",
  matchValue: "0912055731",
  customerA: {
    id: "cust-A",
    name: "Nguyễn Thu Hà",
    createdAt: "2026-11-01T00:00:00Z",
    conversationCount: 3,
    channels: ["FACEBOOK_PAGE"],
    orderCount: 2,
  },
  customerB: {
    id: "cust-B",
    name: "Thu Hà",
    createdAt: "2026-11-20T00:00:00Z",
    conversationCount: 1,
    channels: ["ZALO_PAGE"],
  },
  createdAt: "2026-11-29T00:00:00Z",
  ...overrides,
});

/** The page's own list, then one count query per tab. */
const mockLists = (
  rows: CustomerMergeSuggestionGetResponseDto[],
  counts = { PENDING: rows.length, MERGED: 0, DISMISSED: 0 },
  page: Partial<{ isPending: boolean }> = {},
) =>
  useListMock.mockImplementation(
    (query) =>
      (query?.perPage === 1
        ? {
            suggestions: [],
            totalData: counts[query.status!],
            isPending: false,
          }
        : {
            suggestions: rows,
            totalData: rows.length,
            isPending: false,
            ...page,
          }) as A,
  );

beforeEach(() => {
  dismissMutateAsync.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("CustomersSuggestions page", () => {
  it("asks the API for the page in the URL", () => {
    mockLists([suggestion()]);

    render(<CustomersSuggestions />, "/?status=MERGED&page=2");

    expect(useListMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: "MERGED", page: 2, perPage: 50 }),
    );
  });

  it("shows each pair with names, channel and history, and no ids or raw field names", () => {
    mockLists([suggestion()]);

    render(<CustomersSuggestions />);

    expect(screen.getByText("Nguyễn Thu Hà")).toBeInTheDocument();
    expect(screen.getByText("Thu Hà")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Facebook · customers.list.conversationCount:3 · customers.suggestions.meta.orderCount:2",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("0912055731")).toBeInTheDocument();
    expect(
      screen.getByLabelText("customers.suggestions.match.phone"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/cust-A/)).not.toBeInTheDocument();
    expect(screen.queryByText("phone")).not.toBeInTheDocument();
  });

  it("asks for pending pairs by default and shows a count on each tab", () => {
    mockLists([suggestion()], { PENDING: 1, MERGED: 12, DISMISSED: 2 });

    render(<CustomersSuggestions />);

    const page = useListMock.mock.calls.find(([q]) => q?.perPage === 50)?.[0];
    expect(page?.status).toBe("PENDING");
    expect(
      screen.getByRole("tab", {
        name: /customers.suggestions.status.MERGED\s*12/,
      }),
    ).toBeInTheDocument();
  });

  it("reads the tab from the address", () => {
    mockLists([]);

    render(<CustomersSuggestions />, "/?status=MERGED");

    const page = useListMock.mock.calls.find(([q]) => q?.perPage === 50)?.[0];
    expect(page?.status).toBe("MERGED");
    expect(
      screen.getByText("customers.suggestions.empty.MERGED.title"),
    ).toBeInTheDocument();
  });

  it("with no pending pair left, points to the merged tab", async () => {
    mockLists([], { PENDING: 0, MERGED: 3, DISMISSED: 0 });
    const user = userEvent.setup();

    render(<CustomersSuggestions />);

    expect(
      screen.getByText("customers.suggestions.empty.PENDING.title"),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", {
        name: "customers.suggestions.empty.PENDING.action",
      }),
    );

    const calls = useListMock.mock.calls.filter(([q]) => q?.perPage === 50);
    expect(calls.at(-1)?.[0]?.status).toBe("MERGED");
  });

  it("shows the table frame while the first page loads", () => {
    mockLists([], undefined, { isPending: true });

    render(<CustomersSuggestions />);

    expect(
      screen.queryByText("customers.suggestions.empty.PENDING.title"),
    ).not.toBeInTheDocument();
  });

  it("dismisses a pair from its row and links Xem và gộp to the review", async () => {
    mockLists([suggestion()]);
    const user = userEvent.setup();

    render(<CustomersSuggestions />);

    expect(
      screen.getByRole("link", {
        name: "customers.suggestions.actions.review",
      }),
    ).toHaveAttribute("href", "/sugg-1");
    await user.click(
      screen.getByRole("button", {
        name: "customers.suggestions.actions.dismiss",
      }),
    );
    expect(dismissMutateAsync).toHaveBeenCalledWith("sugg-1");
  });

  it("offers no actions on a resolved pair", () => {
    mockLists([suggestion({ status: "MERGED" })]);

    render(<CustomersSuggestions />, "/?status=MERGED");

    expect(
      screen.queryByRole("link", {
        name: "customers.suggestions.actions.review",
      }),
    ).not.toBeInTheDocument();
  });
});
