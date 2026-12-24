import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

// Radix Avatar draws the image only after it loads, which jsdom never does.
vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return {
    ...actual,
    Avatar: ({ src }: { src?: string }) => <img alt="avatar" src={src} />,
  };
});

const phone = (matches: boolean) =>
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );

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
  beforeEach(() => phone(false));
  afterEach(() => vi.unstubAllGlobals());

  it("shows the username in parentheses after the name", () => {
    renderSection({ name: "Nguyễn Văn Chủ", username: "chu" });

    expect(screen.getByText("Nguyễn Văn Chủ (chu)")).toBeInTheDocument();
  });

  it("drops the empty parentheses when there is no username", () => {
    renderSection({ name: "Nguyễn Văn Chủ", username: "" });

    expect(screen.getByText("Nguyễn Văn Chủ")).toBeInTheDocument();
  });

  // 10h: no intro line, no Trạng thái row (anyone reading it is active).
  it("drops the intro line and the status row", () => {
    renderSection({ name: "Lan", status: "ACTIVE" });

    expect(
      screen.queryByText("profile.manageYourProfileDetails"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("fields.status")).not.toBeInTheDocument();
    expect(screen.queryByText("profile.status.ACTIVE")).not.toBeInTheDocument();
  });

  it("opens the edit page from a Chỉnh sửa button", () => {
    renderSection({ name: "Lan" });

    expect(screen.getByRole("link", { name: "actions.edit" })).toHaveAttribute(
      "href",
      "/edit",
    );
  });

  it("shows the photo first, the uploaded one before the preset", () => {
    renderSection({
      name: "Lan",
      avatar: "https://api.dicebear.com/preset.svg",
      photo: { cdnUrl: "https://cdn.example.com/lan.png" },
    });

    const [first] = screen.getAllByText(/^profile\.fields\.|^fields\./);
    expect(first).toHaveTextContent("profile.fields.avatar");
    expect(screen.getByRole("img")).toHaveAttribute(
      "src",
      "https://cdn.example.com/lan.png",
    );
  });

  it("shows the sign-up day without the time", () => {
    renderSection({ name: "Lan", signUpDate: "2026-11-16T00:30:00.000Z" });

    const row = screen.getByText("profile.fields.signUpDate").nextSibling;
    expect(row?.textContent).toMatch(/2026/);
    expect(row?.textContent).not.toMatch(/:\d\d/);
  });

  it("puts photo, name and email on the first row on a phone", () => {
    phone(true);
    renderSection({ name: "Lan", email: "lan@shop.vn" });

    expect(screen.getByRole("heading", { name: "Lan" })).toBeInTheDocument();
    expect(screen.getByText("lan@shop.vn")).toBeInTheDocument();
    // The email is not repeated as its own row.
    expect(screen.queryByText("fields.email")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "actions.edit" })).toHaveAttribute(
      "href",
      "/edit",
    );
  });
});
