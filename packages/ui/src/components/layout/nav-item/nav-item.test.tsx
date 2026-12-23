import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { NavAccessProvider } from "./nav-access-context";
import { NavHintPopover } from "./nav-hint-popover";
import { NavItem } from "./nav-item";

/** Base UI listens for native mouse events on the trigger wrapper. */
const hover = (link: HTMLElement) => {
  const trigger = link.parentElement!;
  fireEvent.pointerEnter(trigger, { pointerType: "mouse" });
  fireEvent.mouseEnter(trigger);
  fireEvent.mouseMove(trigger);
};

describe("NavItem", () => {
  it("lights a page's link on the pages under it, unless it ends there", () => {
    render(
      <MemoryRouter initialEntries={["/marketing/sends"]}>
        <NavItem label="Overview" to="/marketing" end />
        <NavItem label="Sent" to="/marketing/sends" />
        <NavItem label="Marketing" to="/marketing" />
      </MemoryRouter>,
    );

    const active = (name: string) =>
      screen
        .getByRole("link", { name })
        .className.includes("shadow-elevation-card-rest");

    expect(active("Overview")).toBe(false);
    expect(active("Sent")).toBe(true);
    expect(active("Marketing")).toBe(true);
  });

  it("shows the hint only after the pointer rests on the link", () => {
    vi.useFakeTimers();
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <NavHintPopover />
        <NavItem
          label="Knowledge"
          to="/knowledge"
          hint={<p>Teach the agent</p>}
        />
        <NavItem label="Tools" to="/tools" hint={<p>Connect the agent</p>} />
      </MemoryRouter>,
    );

    const link = screen.getByRole("link", { name: "Knowledge" });
    hover(link);
    act(() => vi.advanceTimersByTime(300));
    expect(screen.queryByText("Teach the agent")).not.toBeInTheDocument();

    act(() => vi.advanceTimersByTime(600));
    expect(screen.getByText("Teach the agent")).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("keeps the hint shut while the pointer rests on the link's badge", () => {
    vi.useFakeTimers();
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <NavHintPopover />
        <NavItem
          label="Conversations"
          to="/conversations"
          hint={<p>Reply to customers</p>}
          badge={<span>3</span>}
        />
      </MemoryRouter>,
    );

    hover(screen.getByRole("link", { name: /Conversations/ }));
    fireEvent.pointerEnter(screen.getByText("3"), { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(900));
    expect(screen.queryByText("Reply to customers")).not.toBeInTheDocument();

    fireEvent.pointerLeave(screen.getByText("3"), { pointerType: "mouse" });
    vi.useRealTimers();
  });

  it("keeps the link a plain link and swaps the hint when moving to another link", () => {
    vi.useFakeTimers();
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <NavHintPopover />
        <NavItem
          label="Knowledge"
          to="/knowledge"
          hint={<p>Teach the agent</p>}
        />
        <NavItem label="Tools" to="/tools" hint={<p>Connect the agent</p>} />
      </MemoryRouter>,
    );

    const knowledge = screen.getByRole("link", { name: "Knowledge" });
    expect(knowledge.closest("[aria-haspopup]")).toBeNull();
    hover(knowledge);
    act(() => vi.advanceTimersByTime(900));
    expect(screen.getByText("Teach the agent")).toBeInTheDocument();

    fireEvent.mouseLeave(knowledge.parentElement!);
    hover(screen.getByRole("link", { name: "Tools" }));
    act(() => vi.advanceTimersByTime(900));
    expect(screen.getByText("Connect the agent")).toBeInTheDocument();
    vi.useRealTimers();
  });

  describe("foldItems", () => {
    const items = [
      { label: "Tags", to: "/customer-tags" },
      { label: "Duplicates", to: "/customers/suggestions" },
    ];
    // Folded sub-items stay mounted so they can slide open, but leave the
    // tab order and the accessibility tree.
    const folded = (name: string) =>
      screen.getByRole("link", { name, hidden: true }).closest("[inert]") !==
      null;

    it("folds a section's sub-items away while another page is open", () => {
      render(
        <MemoryRouter initialEntries={["/conversations"]}>
          <NavItem label="Customers" to="/customers" items={items} foldItems />
        </MemoryRouter>,
      );

      expect(folded("Tags")).toBe(true);
      expect(folded("Duplicates")).toBe(true);
      expect(
        screen.getAllByRole("link", { name: "Customers" })[0],
      ).not.toHaveClass("max-lg:hidden");
    });

    it.each(["/customers", "/customers/123", "/customer-tags"])(
      "opens them on %s, a page of the section",
      (path) => {
        render(
          <MemoryRouter initialEntries={[path]}>
            <NavItem
              label="Customers"
              to="/customers"
              items={items}
              foldItems
            />
          </MemoryRouter>,
        );

        expect(folded("Tags")).toBe(false);
        expect(folded("Duplicates")).toBe(false);
      },
    );

    it("keeps them open everywhere without foldItems", () => {
      render(
        <MemoryRouter initialEntries={["/conversations"]}>
          <NavItem label="Customers" to="/customers" items={items} />
        </MemoryRouter>,
      );

      expect(folded("Tags")).toBe(false);
    });
  });

  describe("without a NavAccessProvider", () => {
    it("renders every item, including ones that declare an ability (allow-all default)", () => {
      render(
        <MemoryRouter initialEntries={["/dashboard"]}>
          <NavItem
            label="Customers"
            to="/customers"
            ability={{ action: "manage", subject: "CUSTOMER" }}
            items={[
              { label: "Overview", to: "/customers/overview" },
              {
                label: "Suggestions",
                to: "/customers/suggestions",
                ability: { action: "read", subject: "CUSTOMER" },
              },
            ]}
          />
        </MemoryRouter>,
      );

      expect(screen.getByText("Overview")).toBeInTheDocument();
      expect(screen.getByText("Suggestions")).toBeInTheDocument();
    });
  });

  describe("with a NavAccessProvider that denies one child", () => {
    const can = (ability: { action: string; subject: string }) =>
      ability.subject !== "CUSTOMER";

    it("hides the denied child and shrinks the rail to the remaining child count", () => {
      const { container } = render(
        <MemoryRouter initialEntries={["/customers"]}>
          <NavAccessProvider can={can}>
            <NavItem
              label="Customers"
              to="/customers"
              items={[
                { label: "A", to: "/customers/a" },
                { label: "B", to: "/customers/b" },
                { label: "C", to: "/customers/c" },
                {
                  label: "D",
                  to: "/customers/d",
                  ability: { action: "read", subject: "CUSTOMER" },
                },
              ]}
            />
          </NavAccessProvider>
        </MemoryRouter>,
      );

      expect(screen.getByText("A")).toBeInTheDocument();
      expect(screen.getByText("B")).toBeInTheDocument();
      expect(screen.getByText("C")).toBeInTheDocument();
      expect(screen.queryByText("D")).not.toBeInTheDocument();

      // 4 children minus the denied one leaves 3 -> (3 - 1) * 30 + 14 = 74
      const rail = container.querySelector('[aria-hidden="true"]');
      expect(rail).toHaveStyle({ height: "74px" });
    });
  });

  describe("with a NavAccessProvider that denies the top-level item's own ability", () => {
    it("hides the whole item, not just its children", () => {
      render(
        <MemoryRouter initialEntries={["/customers"]}>
          <NavAccessProvider can={() => false}>
            <NavItem
              label="Customers"
              to="/customers"
              ability={{ action: "manage", subject: "CUSTOMER" }}
            />
          </NavAccessProvider>
        </MemoryRouter>,
      );

      expect(screen.queryByText("Customers")).not.toBeInTheDocument();
      expect(screen.queryByRole("link")).not.toBeInTheDocument();
    });
  });

  describe("explicit `end` vs the `items?.some(...)` heuristic", () => {
    it("does not mark the link active when `end` is explicitly true and the path doesn't match exactly", () => {
      render(
        <MemoryRouter initialEntries={["/customers/123"]}>
          <NavItem label="Customers" to="/customers" type="extension" end />
        </MemoryRouter>,
      );

      expect(
        screen.getByRole("link", { name: "Customers" }),
      ).not.toHaveAttribute("aria-current");
    });

    it("keeps the old prefix-active heuristic when `end` is omitted and no item matches the pathname", () => {
      render(
        <MemoryRouter initialEntries={["/customers/123"]}>
          <NavItem label="Customers" to="/customers" type="extension" />
        </MemoryRouter>,
      );

      expect(screen.getByRole("link", { name: "Customers" })).toHaveAttribute(
        "aria-current",
        "page",
      );
    });

    it("resolves `end` to true via `items?.some(...)` when a child's `to` equals the pathname, turning the parent inactive", () => {
      render(
        <MemoryRouter initialEntries={["/customers/overview"]}>
          <NavItem
            label="Customers"
            to="/customers"
            type="extension"
            items={[{ label: "Overview", to: "/customers/overview" }]}
          />
        </MemoryRouter>,
      );

      // items?.some(i => i.to === pathname) is true, so end resolves to true;
      // "/customers" isn't an exact match for "/customers/overview" -> inactive.
      // (The item's presence also renders a duplicate mobile-only link with
      // the same name, so pick the first — the outer, desktop-visible one.)
      expect(
        screen.getAllByRole("link", { name: "Customers" })[0],
      ).not.toHaveAttribute("aria-current");
    });

    it("stays broadly prefix-active when no item's `to` equals the pathname", () => {
      render(
        <MemoryRouter initialEntries={["/customers/overview"]}>
          <NavItem
            label="Customers"
            to="/customers"
            type="extension"
            items={[{ label: "Other", to: "/customers/other" }]}
          />
        </MemoryRouter>,
      );

      expect(
        screen.getAllByRole("link", { name: "Customers" })[0],
      ).toHaveAttribute("aria-current", "page");
    });
  });

  describe("active state", () => {
    it("prefix-matches for type=core, excluding the root path", () => {
      render(
        <MemoryRouter initialEntries={["/users/123"]}>
          <NavItem label="Users" to="/users" type="core" />
          <NavItem label="Dashboard" to="/" type="core" />
        </MemoryRouter>,
      );

      expect(screen.getByRole("link", { name: "Users" }).className).toContain(
        "shadow-elevation-card-rest",
      );
      expect(
        screen.getByRole("link", { name: "Dashboard" }).className,
      ).not.toContain("shadow-elevation-card-rest");
    });

    it("prefix-matches for type=setting the same way", () => {
      render(
        <MemoryRouter initialEntries={["/settings/profile"]}>
          <NavItem label="Profile" to="/settings/profile" type="setting" />
        </MemoryRouter>,
      );

      expect(screen.getByRole("link", { name: "Profile" }).className).toContain(
        "shadow-elevation-card-rest",
      );
    });

    it("respects `end` for both type=extension and type=core", () => {
      render(
        <MemoryRouter initialEntries={["/users/123"]}>
          <NavItem label="Users Ext" to="/users" type="extension" end />
          <NavItem label="Users Core" to="/users" type="core" end />
        </MemoryRouter>,
      );

      // end=true and "/users/123" isn't an exact match -> not active
      expect(
        screen.getByRole("link", { name: "Users Ext" }).className,
      ).not.toContain("shadow-elevation-card-rest");
      expect(
        screen.getByRole("link", { name: "Users Core" }).className,
      ).not.toContain("shadow-elevation-card-rest");
    });
  });
});
