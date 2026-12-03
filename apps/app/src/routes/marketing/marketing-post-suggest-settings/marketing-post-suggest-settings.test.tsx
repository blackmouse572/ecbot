import "@/i18n";
import i18n from "@/i18n";
import { Form } from "@repo/ui/common-components";
import { TooltipProvider } from "@medusajs/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const update = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

vi.mock("@/hooks/api/accounts", () => ({
  useAccounts: () => ({
    accounts: [
      {
        id: "fb",
        name: "Lumi Hà Nội",
        type: "FACEBOOK_PAGE",
        status: "ACTIVE",
      },
      { id: "tg", name: "Lumi Deals", type: "TELEGRAM_BOT", status: "ACTIVE" },
    ],
  }),
}));

vi.mock("@/hooks/api/marketing-posts", () => ({
  useMarketingPostSuggestSettings: () => ({
    settings: {
      enabled: true,
      perWeek: 3,
      time: "20:00",
      days: [2, 4, 6],
      accountIds: ["fb"],
      sources: ["KNOWLEDGE", "HOLIDAYS"],
      avoid: null,
    },
    isLoading: false,
    isError: false,
  }),
  useUpdateMarketingPostSuggestSettings: () => ({
    mutateAsync: update,
    isPending: false,
  }),
}));

vi.mock("@/components/modals", () => {
  const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    useRouteModal: () => ({ handleSuccess: vi.fn() }),
    RouteDrawer: Object.assign(Pass, {
      Header: Pass,
      Title: Pass,
      Body: Pass,
      Form: ({
        form,
        children,
      }: {
        form: UseFormReturn;
        children: ReactNode;
      }) => <Form {...form}>{children}</Form>,
      Footer: Pass,
      Close: Pass,
    }),
  };
});

import { MarketingPostSuggestSettings } from "./marketing-post-suggest-settings";

describe("MarketingPostSuggestSettings", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  beforeEach(() => {
    update.mockReset().mockResolvedValue({});
  });

  it("keeps Số bài mỗi tuần within the ticked days, and saves", async () => {
    render(
      <TooltipProvider>
        <MemoryRouter>
          <MarketingPostSuggestSettings />
        </MemoryRouter>
      </TooltipProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "T5" }));
    fireEvent.click(screen.getByRole("button", { name: /Lumi Deals/ }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        enabled: true,
        perWeek: 2,
        time: "20:00",
        days: [2, 6],
        accountIds: ["fb", "tg"],
        sources: ["KNOWLEDGE", "HOLIDAYS"],
        avoid: null,
      }),
    );
  });
});
