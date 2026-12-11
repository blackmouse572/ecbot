import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuthHero } from "./auth-hero";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

// The panel text used to be baked into English artwork, so Vietnamese
// owners met "What can  i help with?" on their first screen. It is text now.
describe("AuthHero", () => {
  it.each(["login", "signup"] as const)(
    "shows the %s headline and use cases as translated text",
    (variant) => {
      render(<AuthHero variant={variant} />);

      expect(
        screen.getByRole("heading", { name: `${variant}.title` }),
      ).toBeInTheDocument();
      expect(screen.getAllByRole("listitem")).toHaveLength(5);
      expect(screen.getByText("pills.handoff")).toBeInTheDocument();
    },
  );
});
