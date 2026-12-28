import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { PostQuickLookBody } from "./post-quick-look-body";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/api/marketing-posts", () => ({
  useRetryMarketingPost: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "ws" }),
}));
vi.mock("@/hooks/use-date", () => ({
  useDate: () => ({ formatDate: () => "date" }),
}));
vi.mock("../use-suggestion-actions", () => ({
  useSuggestionActions: () => ({}),
}));
vi.mock("./use-calendar-params", () => ({
  useCalendarParams: () => ({ restore: {} }),
}));
vi.mock("../components/post-actions", () => ({
  PostActions: () => <button>more</button>,
}));
vi.mock("../components/post-target-row", () => ({
  PostTargetRow: ({ target }: { target: { accountName: string } }) => (
    <div>{target.accountName}</div>
  ),
}));

const post = {
  id: "p1",
  status: "PUBLISHED",
  text: "Long post text",
  imageUrls: [],
  targets: [{ accountId: "a1", accountName: "Shop page", status: "PUBLISHED" }],
} as unknown as MarketingPostGetResponseDto;

const viewport = (element: HTMLElement) =>
  element.closest('[data-slot="scroll-area-viewport"]');

describe("PostQuickLookBody", () => {
  it("scrolls the text and accounts apart, above a footer that stays", () => {
    render(<PostQuickLookBody post={post} />, { wrapper: MemoryRouter });

    const content = viewport(screen.getByText("Long post text"));
    expect(content).not.toBeNull();
    const accounts = viewport(screen.getByText("Shop page"));
    expect(accounts).not.toBeNull();
    expect(accounts).not.toBe(content);
    expect(viewport(screen.getByText("more"))).toBeNull();
  });
});
