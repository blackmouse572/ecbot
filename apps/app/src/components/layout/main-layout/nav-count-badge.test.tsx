import i18n from "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FC } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import en from "@/i18n/translations/en.json";
import vi_ from "@/i18n/translations/vi.json";
import { BlockedAccountsBadge } from "./blocked-accounts-badge";
import { NavCountBadge } from "./nav-count-badge";
import { PausedConversationsBadge } from "./paused-conversations-badge";
import { PendingSuggestionsBadge } from "./pending-suggestions-badge";
import { ToolsAttentionBadge } from "./tools-attention-badge";

// A distinct count per badge, so each one is found by its own number.
vi.mock("@/hooks/api/nav-counts", () => ({
  useNavCounts: () => ({
    accountsNeedingAttention: 1,
    pendingSuggestions: 2,
    toolsNeedingAttention: 4,
  }),
}));
vi.mock("@/hooks/api/conversations", () => ({
  usePausedConversationsCount: () => 3,
}));

const BADGES: [FC, number, keyof typeof en.app.nav.badges][] = [
  [BlockedAccountsBadge, 1, "accounts"],
  [PendingSuggestionsBadge, 2, "suggestions"],
  [PausedConversationsBadge, 3, "conversations"],
  [ToolsAttentionBadge, 4, "tools"],
];

describe("NavCountBadge", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  it("explains what the count means on hover", async () => {
    render(
      <TooltipProvider delayDuration={0}>
        <NavCountBadge count={3} color="red" tooltip="Channels blocked" />
      </TooltipProvider>,
    );
    expect(screen.queryByRole("tooltip")).toBeNull();

    await userEvent.hover(screen.getByText("3"));

    expect((await screen.findByRole("tooltip")).textContent).toBe(
      "Channels blocked",
    );
  });

  it("renders nothing when there is nothing to count", () => {
    const { container } = render(
      <TooltipProvider>
        <NavCountBadge count={0} color="red" tooltip="Channels blocked" />
      </TooltipProvider>,
    );

    expect(container.firstChild).toBeNull();
  });

  it.each(BADGES)("%o carries its own copy", (Badge, count, key) => {
    render(
      <TooltipProvider>
        <Badge />
      </TooltipProvider>,
    );

    expect(
      screen.getByLabelText(`${count}, ${en.app.nav.badges[key]}`),
    ).toBeTruthy();
    expect(vi_.app.nav.badges[key]).toBeTruthy();
  });
});
