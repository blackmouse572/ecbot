import { TooltipProvider } from "@medusajs/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import en from "@/i18n/translations/en.json";
import vi from "@/i18n/translations/vi.json";
import { NavCountBadge } from "./nav-count-badge";

const BADGE_KEYS = [
  "accounts",
  "suggestions",
  "conversations",
  "tools",
] as const;

describe("NavCountBadge", () => {
  it("explains what the count means on hover", async () => {
    render(
      <TooltipProvider>
        <NavCountBadge count={3} color="red" tooltip="Channels blocked" />
      </TooltipProvider>,
    );

    await userEvent.hover(screen.getByText("3"));

    expect(
      (await screen.findAllByText("Channels blocked")).length,
    ).toBeGreaterThan(0);
  });

  it("renders nothing when there is nothing to count", () => {
    const { container } = render(
      <TooltipProvider>
        <NavCountBadge count={0} color="red" tooltip="Channels blocked" />
      </TooltipProvider>,
    );

    expect(container.firstChild).toBeNull();
  });

  it("has tooltip copy for every sidebar badge in both languages", () => {
    for (const dict of [en, vi]) {
      for (const key of BADGE_KEYS) {
        expect(dict.app.nav.badges[key]).toBeTruthy();
      }
    }
  });
});
