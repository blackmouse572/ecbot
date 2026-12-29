import "@/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const current = vi.hoisted(() => ({
  workspace: undefined as { slug: string } | undefined,
}));
const me = vi.hoisted(() => ({
  user: { name: "Ada", email: "ada@example.com" } as {
    name: string;
    email: string;
    avatar?: string;
    photo?: { cdnUrl?: string };
  },
}));

// Mirrors the enterprise sidebar sections (the subscription badge): they read
// the current workspace, so mounting one without a workspace throws.
vi.mock("@/routes/enterprise.user-section", () => ({
  enterpriseUserSection: () => [
    () => (
      <span data-testid="enterprise-section">{current.workspace.slug}</span>
    ),
  ],
}));

vi.mock("@/hooks/api", () => ({
  useMe: () => ({
    user: me.user,
    isPending: false,
    isError: false,
  }),
  useLogout: () => vi.fn(),
  useWorkspace: () => ({ workspace: current.workspace }),
}));

const language = vi.hoisted(() => ({
  current: "en",
  changeLanguage: vi.fn(),
}));

vi.mock("@/hooks/use-language-preferences", () => ({
  useLanguagePreferences: () => ({
    currentLanguage: language.current,
    changeLanguage: language.changeLanguage,
  }),
}));

vi.mock("../../../providers/theme-provider", () => ({
  useTheme: () => ({ theme: "light", setTheme: vi.fn() }),
}));

// Radix only mounts the avatar image after it loads, which never happens in
// jsdom; render the src directly so the test can assert it.
vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");

  return {
    ...actual,
    Avatar: ({ src, fallback }: { src?: string; fallback?: string }) =>
      src ? <img src={src} alt="" /> : <span>{fallback}</span>,
  };
});

import { UserMenu } from "./user-menu";

beforeEach(() => {
  me.user = { name: "Ada", email: "ada@example.com" };
});

describe("UserMenu avatar", () => {
  const renderMenu = () =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <UserMenu />
        </MemoryRouter>
      </QueryClientProvider>,
    );

  it("shows the user's avatar when there is no uploaded photo", () => {
    me.user = {
      name: "Ada",
      email: "ada@example.com",
      avatar: "https://cdn.example.com/ada.png",
    };
    const { container } = renderMenu();

    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://cdn.example.com/ada.png",
    );
  });

  it("prefers the uploaded photo over the avatar", () => {
    me.user = {
      name: "Ada",
      email: "ada@example.com",
      avatar: "https://cdn.example.com/ada.png",
      photo: { cdnUrl: "https://cdn.example.com/photo.png" },
    };
    const { container } = renderMenu();

    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://cdn.example.com/photo.png",
    );
  });
});

describe("UserMenu enterprise sections", () => {
  it("stays unmounted where the URL carries no workspace", () => {
    current.workspace = undefined;

    render(
      <MemoryRouter>
        <UserMenu />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId("enterprise-section")).toBeNull();
  });

  it("mounts once a workspace is resolved", () => {
    current.workspace = { slug: "kunmart" };

    render(
      <MemoryRouter>
        <UserMenu />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("enterprise-section")).toHaveTextContent(
      "kunmart",
    );
  });
});

describe("UserMenu items", () => {
  const openMenu = async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <UserMenu />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole("button", { name: /Ada/ }));
  };

  it("keeps only account settings and theme, with no changelog", async () => {
    current.workspace = { slug: "kunmart" };

    await openMenu();

    expect(
      screen.getByRole("menuitem", { name: "Account settings" }),
    ).toHaveAttribute("href", "/settings/profile");
    expect(screen.getByRole("menuitem", { name: "Theme" })).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Language" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "What's New" })).toBeNull();
    expect(
      screen.queryByRole("menuitem", { name: "Workspace settings" }),
    ).toBeNull();
  });
});

describe("UserMenu language", () => {
  const openLanguage = async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <UserMenu />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole("button", { name: /Ada/ }));
    await user.click(screen.getByRole("menuitem", { name: "Language" }));
    return user;
  };

  it("filters languages with the search box and switches", async () => {
    const user = await openLanguage();

    expect(
      await screen.findByRole("menuitemradio", { name: "English" }),
    ).toBeChecked();

    const search = screen.getByRole("searchbox");
    await waitFor(() => expect(search).toHaveFocus());
    // "eng" sits inside "Tiếng" too; only word starts count.
    await user.type(search, "eng", { skipClick: true });
    expect(
      screen.getAllByRole("menuitemradio").map((i) => i.textContent),
    ).toEqual(["English"]);

    await user.clear(search);
    await user.type(search, "viet", { skipClick: true });
    expect(screen.queryByRole("menuitemradio", { name: "English" })).toBeNull();
    // userEvent's pointer moves close the Radix submenu in jsdom.
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Tiếng Việt" }));

    expect(language.changeLanguage).toHaveBeenCalledWith("vi");
  });

  it("stacks the submenu above the page like the menu itself", async () => {
    await openLanguage();

    const submenu = (
      await screen.findByRole("menuitemradio", { name: "English" })
    ).closest("[role=menu]");
    expect(submenu).toHaveClass("z-50");
  });
});
