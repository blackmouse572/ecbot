import i18n from "@/i18n";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AuthHero } from "./auth-hero";

// The panel text used to be baked into English artwork, so Vietnamese
// owners met "What can  i help with?" on their first screen. It is text now,
// rendered with the real translations so a key typo cannot show
// "pills.winBack" while the suite stays green.
describe("AuthHero", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it.each([
    ["en", "login", "Answers your customers", "Hand over to staff when needed"],
    ["en", "signup", "answer on every channel", "Bring customers back"],
    ["vi", "login", "Trả lời khách thay bạn", "Chuyển nhân viên khi cần"],
    ["vi", "signup", "trả lời trên mọi kênh", "Nhắc khách quay lại"],
  ] as const)(
    "shows the %s %s headline and use cases as text",
    async (lang, variant, title, pill) => {
      await i18n.changeLanguage(lang);
      render(<AuthHero variant={variant} />);

      expect(screen.getByRole("heading").textContent).toContain(title);
      const pills = screen.getAllByRole("listitem");
      expect(pills).toHaveLength(5);
      expect(pills.map((p) => p.textContent)).toContain(pill);
      expect(pills.every((p) => !p.textContent?.includes("pills."))).toBe(true);
    },
  );
});
