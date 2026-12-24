import "@/i18n";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@medusajs/ui";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Actions the signed-in member holds on CLIENT_CREDENTIAL. "manage" stands
// for every action, as in CASL (owners and the built-in Admin role).
const current = vi.hoisted(() => ({
  actions: ["manage"] as string[],
  listError: null as unknown,
  listEnabled: undefined as boolean | undefined,
  credentials: null as unknown[] | null,
}));

vi.mock("@repo/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@repo/auth")>()),
  useAbility: () => ({
    can: (action: string, subject: string) =>
      subject === "CLIENT_CREDENTIAL" &&
      (current.actions.includes("manage") || current.actions.includes(action)),
  }),
}));
vi.mock("@/hooks/api", () => ({
  useWorkspace: () => ({ workspace: { slug: "kunmart", name: "Kunmart" } }),
}));
vi.mock("@/hooks/api/client-credentials", () => ({
  useClientCredentialList: ({ enabled }: { enabled: boolean }) => {
    current.listEnabled = enabled;
    return {
      isError: enabled && !!current.listError,
      error: current.listError,
      credentials: current.credentials ?? [
        {
          id: "c1",
          name: "Claude Desktop",
          key: "pk_123",
          isActive: true,
          createdAt: "2026-11-01T00:00:00Z",
          lastUsedAt: null,
          createdBy: { id: "u1", name: "Ada", email: "ada@example.com" },
        },
      ],
      isLoading: false,
    };
  },
  useCreateClientCredential: () => ({
    mutateAsync: async () => ({ id: "c2", key: "pk_new", secret: "sk_new" }),
    isPending: false,
  }),
  useDeleteClientCredential: () => ({ mutateAsync: vi.fn() }),
  useRotateClientCredential: () => ({ mutateAsync: vi.fn() }),
}));

import { ClientCredentials } from "./client-credentials";

// The data table scrolls its body on render; jsdom has no layout.
Element.prototype.scroll = vi.fn();

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <MemoryRouter initialEntries={["/kunmart/settings/api-keys"]}>
          <Routes>
            <Route path="/:workspaceSlug/*" element={<ClientCredentials />} />
          </Routes>
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );

const forbidden = { response: { status: 403, data: { statusCode: 5100 } } };

describe("API keys page", () => {
  beforeEach(() => {
    current.actions = ["manage"];
    current.listError = null;
    current.credentials = null;
  });

  // 10e: the title stands alone, with no line under it.
  it("shows the title alone and the MCP quick start", () => {
    current.actions = ["manage"];
    renderPage();

    expect(screen.getByRole("heading", { name: "API keys" })).toBeTruthy();
    expect(
      screen.queryByText(/Connect Kunmart to your own systems/),
    ).toBeNull();
    expect(screen.getByText("https://mcp.ecbot.dev/mcp")).toBeTruthy();
    expect(screen.getByText("x-api-key: <your key>")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /MCP setup guide/ }),
    ).toHaveAttribute("href", "https://ecbot.dev/en/docs/dev/mcp");
  });

  it("lists who created each key", () => {
    current.actions = ["manage"];
    renderPage();

    const headers = screen
      .getAllByRole("columnheader")
      .map((th) => th.textContent);
    expect(headers.slice(0, 6)).toEqual([
      "Name",
      "Key ID",
      "Created by",
      "Status",
      "Last used",
      "Created",
    ]);
    expect(screen.getByRole("link", { name: /Ada/ }).getAttribute("href")).toBe(
      "/kunmart/settings/members/u1",
    );
  });

  it("says when a key was last used, or that it never was", () => {
    current.credentials = [
      {
        id: "c1",
        name: "Claude Desktop",
        key: "pk_123",
        isActive: true,
        createdAt: "2026-11-01T00:00:00Z",
        lastUsedAt: "2026-11-03T08:40:00Z",
      },
      {
        id: "c2",
        name: "Zapier test",
        key: "pk_456",
        isActive: false,
        createdAt: "2026-11-02T00:00:00Z",
        lastUsedAt: null,
      },
    ];
    renderPage();

    const used = screen.getByText("Claude Desktop").closest("tr")!;
    expect(within(used).getByText(/3 Nov/)).toBeTruthy();
    expect(screen.getByText("Never used")).toBeTruthy();
    expect(screen.getByText("Inactive")).toBeTruthy();
  });

  // The list comes first; how to connect an MCP client sits in its own card
  // below it, and stays when there is no key yet.
  it("puts the MCP card after the key list, even with no keys", () => {
    renderPage();
    const list = screen.getByRole("heading", { name: "API keys" });
    const mcp = screen.getByRole("heading", {
      name: "Connect an AI client with MCP",
    });
    expect(
      list.compareDocumentPosition(mcp) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.getByText("Claude Desktop").compareDocumentPosition(mcp) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps the MCP card when there is no key yet", () => {
    current.credentials = [];
    renderPage();

    expect(screen.getByText("No API keys yet")).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Connect an AI client with MCP" }),
    ).toBeTruthy();
  });

  it("tells members without permission who can create keys", () => {
    current.actions = ["read"];
    renderPage();

    expect(screen.queryByRole("button", { name: "Create API key" })).toBeNull();
    expect(screen.getByTestId("api-keys-no-permission").textContent).toBe(
      "You can't create API keys in this workspace. Ask the owner or an admin.",
    );
  });

  it("keeps the new key open until it is copied or marked saved", async () => {
    current.actions = ["manage"];
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Create API key" }));
    const name = await screen.findByPlaceholderText(
      "e.g. Claude Desktop, Zapier",
    );
    expect(
      screen.getByText("Helps you recognise where this key is used."),
    ).toBeTruthy();
    await user.type(name, "Zapier");
    await user.click(screen.getByRole("button", { name: "Create" }));

    const dialog = await screen.findByRole("dialog", {
      name: "API key created",
    });
    expect(within(dialog).getByText("pk_new:sk_new")).toBeTruthy();
    expect(
      dialog.querySelector('pre[data-language="json"]')?.textContent,
    ).toContain('"x-api-key": "pk_new:sk_new"');
    expect(
      within(dialog).getByText(
        "The full key is the Key ID plus the secret. Only this full value works.",
      ),
    ).toBeTruthy();

    const done = within(dialog).getByRole("button", { name: "Done" });
    expect(done).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(
      screen.getByRole("dialog", { name: "API key created" }),
    ).toBeTruthy();

    await user.click(within(dialog).getByRole("checkbox"));
    expect(done).toBeEnabled();
  });

  const openRowMenu = async () => {
    const user = userEvent.setup();
    const row = screen.getByText("Claude Desktop").closest("tr")!;
    const trigger = within(row).queryByRole("button");
    if (trigger) await user.click(trigger);
    return trigger;
  };

  it.each([
    ["the owner", ["manage"]],
    ["an admin", ["manage"]],
  ])("lets %s rotate and delete a key", async (_who, actions) => {
    current.actions = actions;
    renderPage();

    expect(await openRowMenu()).toBeTruthy();
    expect(await screen.findByText("Rotate secret")).toBeTruthy();
    expect(screen.getByText("Delete")).toBeTruthy();
  });

  it("offers only the actions the member is allowed", async () => {
    current.actions = ["read", "delete"];
    renderPage();

    await openRowMenu();
    expect(await screen.findByText("Delete")).toBeTruthy();
    expect(screen.queryByText("Rotate secret")).toBeNull();
  });

  it("drops the actions column for a member who may only read", async () => {
    current.actions = ["read"];
    renderPage();

    expect(await openRowMenu()).toBeNull();
    expect(screen.getAllByRole("columnheader")).toHaveLength(6);
  });

  it("explains the key ID column", () => {
    renderPage();

    expect(
      screen.getByLabelText(
        "Public ID only. The full key is shown once, when you create it.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("pk_123").className).toContain("text-ui-fg-muted");
  });

  it("does not ask for keys a member may not read", () => {
    current.actions = [];
    renderPage();

    expect(current.listEnabled).toBe(false);
    expect(screen.getByTestId("api-keys-no-access").textContent).toBe(
      "You can't view API keys in this workspace. Ask the owner or an admin.",
    );
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("button", { name: "Create API key" })).toBeNull();
  });

  it("shows the same message when the list call answers 403", () => {
    current.actions = ["manage"];
    current.listError = forbidden;
    renderPage();

    expect(screen.getByTestId("api-keys-no-access")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
