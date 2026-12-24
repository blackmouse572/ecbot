import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", async () => {
  const actual =
    await vi.importActual<typeof import("react-i18next")>("react-i18next");
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string) => key,
      i18n: { language: "vi" },
    }),
  };
});

import { ProfileGeneralSection } from "./profile-general-section";

const renderSection = (user: object) =>
  render(
    <MemoryRouter>
      <ProfileGeneralSection
        user={
          {
            email: "chu@shop.vn",
            status: "active",
            signUpDate: "2026-01-01",
            country: { name: "Việt Nam" },
            ...user,
          } as never
        }
      />
    </MemoryRouter>,
  );

describe("ProfileGeneralSection", () => {
  it("edits with a direct button, not a menu", () => {
    renderSection({ name: "Lan" });

    expect(screen.getByRole("link", { name: "actions.edit" })).toHaveAttribute(
      "href",
      "/edit",
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the username in parentheses after the name", () => {
    renderSection({ name: "Nguyễn Văn Chủ", username: "chu" });

    expect(screen.getByText("Nguyễn Văn Chủ (chu)")).toBeInTheDocument();
  });

  it("drops the empty parentheses when there is no username", () => {
    renderSection({ name: "Nguyễn Văn Chủ", username: "" });

    expect(screen.getByText("Nguyễn Văn Chủ")).toBeInTheDocument();
  });

  it("shows the status as a label, not the raw API value", () => {
    renderSection({ name: "Lan", status: "ACTIVE" });

    expect(screen.getByText("profile.status.ACTIVE")).toBeInTheDocument();
    expect(screen.queryByText("ACTIVE")).not.toBeInTheDocument();
  });

  it("shows the sign-up time in the reader's own zone on a 24-hour clock", () => {
    renderSection({ name: "Lan", signUpDate: "2026-11-16T00:30:00.000Z" });

    const row = screen.getByText("profile.fields.signUpDate").nextSibling;
    expect(row?.textContent).toMatch(/2026/);
    expect(row?.textContent).not.toMatch(/AM|PM|UTC/);
    expect(row?.textContent).toContain(
      `${String(new Date("2026-11-16T00:30:00.000Z").getHours()).padStart(2, "0")}:30`,
    );
  });
});
