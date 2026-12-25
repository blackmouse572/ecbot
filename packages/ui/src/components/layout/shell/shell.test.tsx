import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Link, RouterProvider } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { SidebarProvider, useSidebarRail } from "../sidebar";
import { Shell } from "./shell";

const mobileNavLabels = {
  title: "Navigation",
  description: "Navigate through the application.",
};

const renderShell = (
  topbarActions?: React.ReactNode,
  initialEntry = "/channels/acme",
) => {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <SidebarProvider>
            <Shell
              mobileNavLabels={mobileNavLabels}
              topbarActions={topbarActions}
            >
              <div>sidebar content</div>
            </Shell>
          </SidebarProvider>
        ),
        children: [
          {
            path: "inbox",
            handle: { private: true },
            element: <div>Customer inbox</div>,
          },
          {
            path: "channels",
            handle: { breadcrumb: () => "Channels" },
            children: [
              {
                path: ":id",
                handle: { breadcrumb: () => "Acme Corp" },
                element: <div>Account detail</div>,
              },
            ],
          },
        ],
      },
    ],
    { initialEntries: [initialEntry] },
  );

  return render(<RouterProvider router={router} />);
};

const getDesktopToggleButton = () =>
  screen
    .getAllByRole("button")
    .find(
      (btn) =>
        btn.className.includes("lg:flex") &&
        !btn.className.includes("max-lg:flex"),
    )!;

const getMobileToggleButton = () =>
  screen
    .getAllByRole("button")
    .find((btn) => btn.className.includes("max-lg:flex"))!;

const getDesktopRail = (container: HTMLElement) =>
  Array.from(container.querySelectorAll("div")).find((el) =>
    el.className.includes("w-[220px]"),
  )!;

describe("Shell", () => {
  it("renders breadcrumbs in order, with only the last one non-linked", () => {
    renderShell();

    const list = screen.getByRole("list");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Channels");
    expect(items[1]).toHaveTextContent("Acme Corp");

    const link = within(items[0]!).getByRole("link", { name: "Channels" });
    expect(link).toHaveAttribute("href", "/channels");

    expect(within(items[1]!).queryByRole("link")).not.toBeInTheDocument();
  });

  it("renders topbarActions in the topbar", () => {
    renderShell(<button>Notifications</button>);

    expect(
      screen.getByRole("button", { name: "Notifications" }),
    ).toBeInTheDocument();
  });

  it("gives the desktop rail a fixed width of 220px", () => {
    const { container } = renderShell();

    const rail = getDesktopRail(container);
    expect(rail.className).toContain("w-[220px]");
  });

  // The sidebar pins its header and footer with z-index. Without its own
  // stacking context those layers outrank a modal portaled to <body> (which
  // has none), and paint over it while the nav between them is hidden.
  it("keeps the desktop rail's layers below modals opened over the page", () => {
    const { container } = renderShell();

    expect(getDesktopRail(container)).toHaveClass("isolate");
  });

  it("hides a sidebar with no icon rail after toggling it closed", async () => {
    const user = userEvent.setup();
    const { container } = renderShell();

    const rail = getDesktopRail(container);
    expect(rail).toHaveClass("lg:flex");
    await user.click(getDesktopToggleButton());
    expect(rail).not.toHaveClass("lg:flex");
  });

  it("uses mobileNavLabels for the mobile drawer's sr-only Dialog.Title/Description", async () => {
    const user = userEvent.setup();
    renderShell();

    await user.click(getMobileToggleButton());

    expect(screen.getByText(mobileNavLabels.title)).toBeInTheDocument();
    expect(screen.getByText(mobileNavLabels.description)).toBeInTheDocument();
  });

  it("dims the main content while a route is loading", async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: (
            <SidebarProvider>
              <Shell mobileNavLabels={mobileNavLabels}>
                <div>sidebar content</div>
              </Shell>
            </SidebarProvider>
          ),
          children: [
            { index: true, element: <Link to="/slow">Go</Link> },
            {
              path: "slow",
              loader: () => new Promise(() => {}),
              element: <div>Slow page</div>,
            },
          ],
        },
      ],
      { initialEntries: ["/"] },
    );

    render(<RouterProvider router={router} />);

    const main = screen.getByRole("main");
    expect(main.className).not.toContain("opacity-25");

    await user.click(screen.getByRole("link", { name: "Go" }));

    expect(main.className).toContain("opacity-25");
  });

  it("keeps rendering the other breadcrumbs when one handle.breadcrumb throws", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: (
            <SidebarProvider>
              <Shell mobileNavLabels={mobileNavLabels}>
                <div>sidebar content</div>
              </Shell>
            </SidebarProvider>
          ),
          children: [
            {
              path: "channels",
              handle: { breadcrumb: () => "Channels" },
              children: [
                {
                  path: "broken",
                  handle: {
                    breadcrumb: () => {
                      throw new Error("boom");
                    },
                  },
                  children: [
                    {
                      path: ":id",
                      handle: { breadcrumb: () => "Acme Corp" },
                      element: <div>Account detail</div>,
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
      { initialEntries: ["/channels/broken/acme"] },
    );

    render(<RouterProvider router={router} />);

    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Channels");
    expect(items[1]).toHaveTextContent("Acme Corp");

    consoleError.mockRestore();
  });

  it("renders children in both the mobile drawer and the desktop rail once the drawer opens", async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: (
            <SidebarProvider>
              <Shell mobileNavLabels={mobileNavLabels}>
                <div>sidebar marker</div>
              </Shell>
            </SidebarProvider>
          ),
        },
      ],
      { initialEntries: ["/"] },
    );

    render(<RouterProvider router={router} />);

    expect(screen.getAllByText("sidebar marker")).toHaveLength(1);

    await user.click(getMobileToggleButton());

    expect(screen.getAllByText("sidebar marker")).toHaveLength(2);
  });
});

describe("Shell private pages", () => {
  it("tags a route with handle.private as data-private, breadcrumbs included", () => {
    renderShell(undefined, "/inbox");
    const page = screen.getByText("Customer inbox").closest("[data-private]");
    expect(page).not.toBeNull();
  });

  it("leaves other pages untagged", () => {
    renderShell();
    expect(
      screen.getByText("Account detail").closest("[data-private]"),
    ).toBeNull();
  });
});

describe("Shell mobileTabBar", () => {
  const renderWithTabBar = (initialEntry = "/") => {
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: (
            <SidebarProvider>
              <Shell
                mobileNavLabels={mobileNavLabels}
                mobileTabBar={<nav aria-label="Tabs">tab bar</nav>}
              >
                <div>sidebar content</div>
              </Shell>
            </SidebarProvider>
          ),
          children: [
            {
              path: "chat",
              handle: { hideTabBar: true },
              element: <p>chat</p>,
            },
          ],
        },
      ],
      { initialEntries: [initialEntry] },
    );
    return render(<RouterProvider router={router} />);
  };

  it("puts the tab bar under the page on phones only", () => {
    renderWithTabBar();

    const tabBar = screen.getByRole("navigation", { name: "Tabs" });
    expect(tabBar.parentElement).toHaveClass("lg:hidden");
  });

  it("drops the phone menu button, since the tabs replace the drawer", () => {
    renderWithTabBar();

    expect(getMobileToggleButton()).toBeUndefined();
    expect(getDesktopToggleButton()).toBeDefined();
  });

  it("hides the tabs on a hideTabBar route and brings the menu back", () => {
    renderWithTabBar("/chat");

    expect(screen.queryByRole("navigation", { name: "Tabs" })).toBeNull();
    expect(getMobileToggleButton()).toBeDefined();
  });
});

describe("Shell railSidebar", () => {
  const SidebarBody = () => (
    <div>{useSidebarRail() ? "icons only" : "full nav"}</div>
  );

  const renderWithRail = () => {
    const router = createMemoryRouter(
      [
        {
          path: "/",
          element: (
            <SidebarProvider>
              <Shell mobileNavLabels={mobileNavLabels} foldsToRail>
                <SidebarBody />
              </Shell>
            </SidebarProvider>
          ),
          children: [
            {
              path: "home",
              element: <Link to="/inbox">to inbox</Link>,
            },
            {
              path: "inbox",
              handle: { railSidebar: true },
              element: <Link to="/home">to home</Link>,
            },
          ],
        },
      ],
      { initialEntries: ["/inbox"] },
    );
    return render(<RouterProvider router={router} />);
  };

  const desktopSidebar = (container: HTMLElement) =>
    container.querySelector("[data-desktop-sidebar]")!;

  it("folds the desktop sidebar to an icon rail, and the topbar button opens it in full", async () => {
    const user = userEvent.setup();
    const { container } = renderWithRail();

    expect(desktopSidebar(container)).toHaveClass("w-14");
    expect(screen.getByText("icons only")).toBeInTheDocument();

    await user.click(getDesktopToggleButton());

    expect(desktopSidebar(container)).toHaveClass("w-[220px]");
    expect(screen.queryByText("icons only")).toBeNull();
  });

  it("keeps the full nav in the phone drawer", async () => {
    const user = userEvent.setup();
    renderWithRail();

    await user.click(getMobileToggleButton());

    expect(
      within(screen.getByRole("dialog")).getByText("full nav"),
    ).toBeInTheDocument();
  });

  it("leaves other pages as the user left the sidebar, and folds again on the way back", async () => {
    const user = userEvent.setup();
    const { container } = renderWithRail();

    await user.click(getDesktopToggleButton());
    await user.click(screen.getByText("to home"));
    expect(desktopSidebar(container)).toHaveClass("w-[220px]");
    expect(screen.queryByText("icons only")).toBeNull();

    await user.click(screen.getByText("to inbox"));
    expect(desktopSidebar(container)).toHaveClass("w-14");
  });

  it("folds the sidebar to icons on any page, never hiding it", async () => {
    const user = userEvent.setup();
    const { container } = renderWithRail();

    await user.click(screen.getByText("to home"));
    await user.click(getDesktopToggleButton());
    expect(desktopSidebar(container)).toHaveClass("lg:flex", "w-14");
    expect(screen.getByText("icons only")).toBeInTheDocument();

    await user.click(getDesktopToggleButton());
    expect(desktopSidebar(container)).toHaveClass("lg:flex", "w-[220px]");
  });

  it("folds other pages to the same rail, and keeps it folded on the way back", async () => {
    const user = userEvent.setup();
    const { container } = renderWithRail();

    await user.click(screen.getByText("to home"));
    await user.click(getDesktopToggleButton());
    expect(desktopSidebar(container)).toHaveClass("lg:flex", "w-14");

    await user.click(screen.getByText("to inbox"));
    expect(desktopSidebar(container)).toHaveClass("lg:flex", "w-14");
  });
});
