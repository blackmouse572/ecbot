import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// jsdom doesn't ship ResizeObserver, which Radix (used by Medusa UI's
// ProgressTabs) instantiates on mount.
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as A).ResizeObserver =
  (globalThis as A).ResizeObserver ?? ResizeObserverMock;

// Read when the form module loads, so Instagram and Threads are enabled for
// these tests.
vi.hoisted(() => {
  vi.stubEnv("VITE_INSTAGRAM_APP_ID", "IG_APP");
  vi.stubEnv("VITE_THREADS_APP_ID", "TH_APP");
});

const linkMutateAsync = vi.fn();
const previewMutateAsync = vi.fn();
const confirmMutateAsync = vi.fn();
const channelQuota = vi.hoisted(() => ({
  value: { full: false, limit: null as number | null },
}));

// The alert's upgrade link needs a router; its own test covers it.
vi.mock("@/components/channel-connect/channel-limit-alert", () => ({
  ChannelLimitAlert: ({ reconnect }: { reconnect?: boolean }) => (
    <div>
      {reconnect
        ? "accounts.create.connect.limitReached"
        : "accounts.create.platform.limitReached"}
    </div>
  ),
}));

vi.mock("@/hooks/api", () => ({
  useLinkAccount: () => ({ mutateAsync: linkMutateAsync, isPending: false }),
  usePreviewAccountLink: () => ({
    mutateAsync: previewMutateAsync,
    isPending: false,
  }),
  useConfirmAccountLink: () => ({
    mutateAsync: confirmMutateAsync,
    isPending: false,
  }),
  useChannelQuota: () => channelQuota.value,
}));

// Captures the platform and callbacks so a test can play the popup finishing.
const oauthLogin = vi.hoisted(() => ({
  handleLinkClick: vi.fn(),
  platform: undefined as string | undefined,
  props: undefined as A,
}));
vi.mock("@/hooks/use-oauth-login", () => ({
  useOAuthLogin: (platform: string, props: A) => {
    oauthLogin.platform = platform;
    oauthLogin.props = props;
    return { handleLinkClick: oauthLogin.handleLinkClick };
  },
}));

// The modal shell provides RouteModalProvider + router blocking that we don't
// exercise here; stub it while keeping the react-hook-form context intact so
// child steps' useFormContext still resolves.
vi.mock("@/components/modals", async () => {
  const React = await vi.importActual<typeof import("react")>("react");
  const rhf =
    await vi.importActual<typeof import("react-hook-form")>("react-hook-form");
  const passthrough = ({ children }: A) => children;
  const RouteFocusModal: A = {
    Form: ({ form, children }: A) =>
      React.createElement(rhf.FormProvider, form, children),
    Header: passthrough,
    Body: passthrough,
  };
  return {
    RouteFocusModal,
    useRouteModal: () => ({ handleSuccess: routeModal.handleSuccess }),
  };
});

const routeModal = vi.hoisted(() => ({ handleSuccess: vi.fn() }));

// The agent step fetches agents; these tests only check the dialog reaches it.
vi.mock("./link-agent-step", () => ({
  LinkAgentStep: ({ accounts }: A) => (
    <div data-testid="link-agent-step">
      {accounts.map((a: A) => a.id).join(",")}
    </div>
  ),
}));

// The import step starts imports; these tests only check the dialog reaches it.
// The picking itself is covered by pick-channels-step.test.tsx.
vi.mock("./pick-channels-step", () => ({
  PickChannelsStep: ({
    preview,
    onConfirm,
    onBack,
  }: {
    preview: { selectionId: string };
    onConfirm: (ids: string[]) => void;
    onBack: () => void;
  }) => (
    <>
      <button type="button" onClick={() => onConfirm(["p-1"])}>
        pick-done {preview.selectionId}
      </button>
      <button type="button" onClick={onBack}>
        pick-back
      </button>
    </>
  ),
}));

vi.mock("./import-step", () => ({
  ImportStep: ({ accounts, onDone }: A) => (
    <div data-testid="import-step">
      {accounts.map((a: A) => a.id).join(",")}
      <button type="button" onClick={onDone}>
        import-done
      </button>
    </div>
  ),
}));

// t interpolates the slot a test asserts on, so messages keep the real value.
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { error?: string; workspace?: string }) =>
      opts?.error
        ? `${key} ${opts.error}`
        : opts?.workspace
          ? `${key} ${opts.workspace}`
          : key,
  }),
  Trans: ({ i18nKey }: { i18nKey: string }) => i18nKey,
}));

vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return {
    ...actual,
    toast: { success: vi.fn(), error: vi.fn() },
  };
});

import { toast, TooltipProvider } from "@medusajs/ui";
import { AccountCreateForm } from "./account-create-form";

const VALID_TELEGRAM_TOKEN = `123456:${"A".repeat(40)}`;

beforeEach(() => {
  linkMutateAsync.mockReset();
  channelQuota.value = { full: false, limit: null };
});

describe("AccountCreateForm — plan channel limit", () => {
  it("disables every channel and says why once the plan is full", () => {
    channelQuota.value = { full: true, limit: 2 };
    render(<AccountCreateForm />);

    expect(
      screen.getByText("accounts.create.platform.limitReached"),
    ).toBeInTheDocument();
    expect(screen.getByText("Telegram").closest("button")).toBeDisabled();
    expect(screen.getByText("Facebook").closest("button")).toBeDisabled();
  });

  it("still lets a failing channel reconnect from its alert", () => {
    channelQuota.value = { full: true, limit: 2 };
    render(<AccountCreateForm initialPlatform="TELEGRAM_BOT" />);

    expect(
      screen.getByRole("button", {
        name: "accounts.create.connect.telegram.cta",
      }),
    ).toBeInTheDocument();
    // A link for a new channel (e.g. from MCP) lands here too: say up front
    // that only reconnecting works.
    expect(
      screen.getByText("accounts.create.connect.limitReached"),
    ).toBeInTheDocument();
  });

  it("keeps channels open while the plan has room", () => {
    render(<AccountCreateForm />);

    expect(
      screen.queryByText("accounts.create.platform.limitReached"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Telegram").closest("button")).toBeEnabled();
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

// Doop 05c: only channels that connect get a card; the rest wait in one row.
describe("AccountCreateForm: platform list", () => {
  it("puts channels that are not ready yet in one row, not on cards", () => {
    render(<AccountCreateForm />);

    const soon = screen.getByRole("list", {
      name: "accounts.create.platform.roadmap",
    });
    expect(within(soon).getByText("Shopee")).toBeInTheDocument();
    expect(within(soon).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getAllByText("Shopee")).toHaveLength(1);
  });

  it("has no line under the title", () => {
    render(<AccountCreateForm />);

    expect(
      screen.queryByText("accounts.create.platform.description"),
    ).not.toBeInTheDocument();
  });
});

describe("AccountCreateForm — link failure toast", () => {
  it("surfaces the real error message in the toast when linking fails", async () => {
    linkMutateAsync.mockRejectedValue(new Error("Invalid bot token"));

    const user = userEvent.setup();
    render(<AccountCreateForm />);

    // Pick Telegram — its connect path calls the link mutation directly.
    await user.click(screen.getByText("Telegram"));

    const tokenInput = screen.getByLabelText(
      "accounts.create.connect.telegram.tokenLabel",
    );
    await user.type(tokenInput, VALID_TELEGRAM_TOKEN);

    await user.click(
      screen.getByRole("button", {
        name: "accounts.create.connect.telegram.cta",
      }),
    );

    const errorToast = vi.mocked(toast.error);
    await vi.waitFor(() => expect(errorToast).toHaveBeenCalled());

    const message = errorToast.mock.calls.at(-1)?.[0] as string;
    expect(message).toContain("Invalid bot token");
  });
});

describe("AccountCreateForm: Telegram token field", () => {
  it("links the field's error to the input through aria-invalid and aria-describedby", async () => {
    const user = userEvent.setup();
    render(<AccountCreateForm />);
    await user.click(screen.getByText("Telegram"));

    const tokenInput = screen.getByLabelText(
      "accounts.create.connect.telegram.tokenLabel",
    );
    expect(tokenInput).toHaveAttribute("aria-invalid", "false");
    await user.type(tokenInput, "not-a-token");

    const error = await screen.findByText(
      "accounts.create.connect.telegram.tokenInvalid",
    );
    expect(tokenInput).toHaveAttribute("aria-invalid", "true");
    expect(tokenInput.getAttribute("aria-describedby")?.split(" ")).toContain(
      error.id,
    );
  });
});

describe("AccountCreateForm: blocked OAuth popup", () => {
  it("shows a translated message, never the raw popup-blocked code", async () => {
    const user = userEvent.setup();
    render(<AccountCreateForm />);
    await user.click(screen.getByText("Zalo"));

    oauthLogin.props.onError?.("popup-blocked");

    const errorToast = vi.mocked(toast.error);
    expect(errorToast).toHaveBeenCalledWith("agentBuilder.ui.connectFailed");
    expect(errorToast.mock.calls.flat().join(" ")).not.toContain(
      "popup-blocked",
    );
  });
});

describe("AccountCreateForm — Instagram", () => {
  it("stays on the roadmap in a build without the Instagram app id", async () => {
    vi.stubEnv("VITE_INSTAGRAM_APP_ID", "");
    vi.resetModules();
    const { AccountCreateForm: Fresh } = await import("./account-create-form");
    render(<Fresh />);

    const soon = screen.getByRole("list", {
      name: "accounts.create.platform.roadmap",
    });
    expect(within(soon).getByText("Instagram")).toBeInTheDocument();
    expect(screen.getByText("Instagram").closest("button")).toBeNull();
    vi.stubEnv("VITE_INSTAGRAM_APP_ID", "IG_APP");
  });

  it("is selectable and links through Instagram Login", async () => {
    linkMutateAsync.mockResolvedValue({ data: { data: null } });

    const user = userEvent.setup();
    render(<AccountCreateForm />);
    await user.click(screen.getByText("Instagram"));

    expect(oauthLogin.platform).toBe("INSTAGRAM_ACCOUNT");
    await oauthLogin.props.onSuccess({ code: "IGcode" });

    expect(linkMutateAsync).toHaveBeenCalledWith({
      code: "IGcode",
      platform: "INSTAGRAM_ACCOUNT",
    });
  });
});

describe("AccountCreateForm — WhatsApp Embedded Signup", () => {
  it("offers Facebook login and manual entry as tabs, Facebook first", async () => {
    const user = userEvent.setup();
    render(<AccountCreateForm />);

    await user.click(screen.getByText("WhatsApp"));

    const oauthTab = screen.getByRole("tab", {
      name: "accounts.create.connect.whatsapp.tabs.oauth",
    });
    const manualTab = screen.getByRole("tab", {
      name: "accounts.create.connect.whatsapp.tabs.manual",
    });
    expect(oauthTab.getAttribute("aria-selected")).toBe("true");
    expect(manualTab.getAttribute("aria-selected")).toBe("false");
    expect(
      screen.queryByLabelText(
        "accounts.create.connect.whatsapp.phoneNumberIdLabel",
      ),
    ).toBeNull();
  });

  it("launches the Facebook popup once terms are accepted", async () => {
    const user = userEvent.setup();
    render(<AccountCreateForm />);

    await user.click(screen.getByText("WhatsApp"));
    const connect = screen.getByRole("button", {
      name: "accounts.create.connect.cta",
    });
    expect((connect as HTMLButtonElement).disabled).toBe(true);

    await user.click(screen.getByRole("checkbox"));
    await user.click(connect);

    expect(oauthLogin.platform).toBe("WHATSAPP_BUSINESS");
    expect(oauthLogin.handleLinkClick).toHaveBeenCalled();
  });

  it("lists the numbers to pick with the code the popup returns", async () => {
    previewMutateAsync.mockResolvedValue(PREVIEW);

    const user = userEvent.setup();
    render(<AccountCreateForm />);
    await user.click(screen.getByText("WhatsApp"));

    await oauthLogin.props.onSuccess({ code: "AQBcode" });

    expect(previewMutateAsync).toHaveBeenCalledWith({
      code: "AQBcode",
      platform: "WHATSAPP_BUSINESS",
    });
  });
});

describe("AccountCreateForm — WhatsApp manual credential", () => {
  it("links with the phone number id and token joined into one code", async () => {
    linkMutateAsync.mockResolvedValue({ data: { data: null } });

    const user = userEvent.setup();
    render(<AccountCreateForm />);

    await user.click(screen.getByText("WhatsApp"));
    await user.click(
      screen.getByRole("tab", {
        name: "accounts.create.connect.whatsapp.tabs.manual",
      }),
    );

    await user.type(
      screen.getByLabelText(
        "accounts.create.connect.whatsapp.phoneNumberIdLabel",
      ),
      " 1055 ",
    );
    await user.type(
      screen.getByLabelText("accounts.create.connect.whatsapp.tokenLabel"),
      "EAAtoken",
    );

    await user.click(
      screen.getByRole("button", {
        name: "accounts.create.connect.whatsapp.cta",
      }),
    );

    await vi.waitFor(() =>
      expect(linkMutateAsync).toHaveBeenCalledWith({
        code: "1055:EAAtoken",
        platform: "WHATSAPP_BUSINESS",
      }),
    );
  });
});

describe("AccountCreateForm — import step", () => {
  it("has no import step for a platform that cannot import", async () => {
    render(<AccountCreateForm />);
    await userEvent.click(screen.getByText("Telegram"));

    expect(
      screen.queryByRole("tab", { name: /accounts.create.steps.import/ }),
    ).not.toBeInTheDocument();
  });
});

const PREVIEW = { selectionId: "sel-1", candidates: [], slotsLeft: null };

describe("AccountCreateForm: pick the Pages to connect", () => {
  it("connects nothing until the picked Pages are confirmed", async () => {
    previewMutateAsync.mockResolvedValue(PREVIEW);
    confirmMutateAsync.mockResolvedValue({
      id: "u-1",
      type: "FACEBOOK_ACCOUNT",
      name: "Lan",
      pages: [{ id: "p-1", type: "FACEBOOK_PAGE", name: "Mây" }],
    });
    linkMutateAsync.mockReset();
    const user = userEvent.setup();
    render(<AccountCreateForm />);
    await user.click(screen.getByText("Facebook"));
    await oauthLogin.props.onSuccess({ code: "FBcode" });

    expect(previewMutateAsync).toHaveBeenCalledWith({
      code: "FBcode",
      platform: "FACEBOOK_ACCOUNT",
    });
    expect(linkMutateAsync).not.toHaveBeenCalled();
    expect(
      screen.getByRole("tab", { name: /accounts.create.steps.pick/ }),
    ).toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: /pick-done/ }));
    expect(confirmMutateAsync).toHaveBeenCalledWith({
      selectionId: "sel-1",
      externalIds: ["p-1"],
    });
    expect(await screen.findByText("Mây")).toBeInTheDocument();
  });

  it("sends the user back to sign in again when the pick has expired", async () => {
    previewMutateAsync.mockResolvedValue(PREVIEW);
    confirmMutateAsync.mockRejectedValue({
      statusCode: 7016,
      message: "expired",
    });
    const user = userEvent.setup();
    render(<AccountCreateForm />);
    await user.click(screen.getByText("Facebook"));
    await oauthLogin.props.onSuccess({ code: "FBcode" });

    await user.click(await screen.findByRole("button", { name: /pick-done/ }));

    expect(
      screen.queryByRole("button", { name: /pick-done/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "accounts.create.connect.cta" }),
    ).toBeInTheDocument();
  });

  it("links a pasted WhatsApp number straight away", async () => {
    linkMutateAsync.mockResolvedValue({
      data: { data: { id: "w-1", type: "WHATSAPP_BUSINESS", name: "0901" } },
    });
    previewMutateAsync.mockReset();
    render(<AccountCreateForm />);
    await userEvent.click(screen.getByText("WhatsApp"));
    await oauthLogin.props.onSuccess({ code: "123:token" });

    expect(previewMutateAsync).not.toHaveBeenCalled();
    expect(linkMutateAsync).toHaveBeenCalled();
  });
});

describe("AccountCreateForm — connect to an agent", () => {
  const connectFacebook = async (data: A) => {
    previewMutateAsync.mockResolvedValue(PREVIEW);
    confirmMutateAsync.mockResolvedValue(data);
    const user = userEvent.setup();
    render(<AccountCreateForm />);
    await user.click(screen.getByText("Facebook"));
    await oauthLogin.props.onSuccess({ code: "FBcode" });
    await user.click(await screen.findByRole("button", { name: /pick-done/ }));
    await user.click(
      await screen.findByRole("button", { name: "actions.continued" }),
    );
  };

  it("offers to import the new Pages' old messages before the agent step", async () => {
    routeModal.handleSuccess.mockReset();
    await connectFacebook({
      id: "u-1",
      type: "FACEBOOK_ACCOUNT",
      name: "Lan",
      pages: [
        { id: "p-1", type: "FACEBOOK_PAGE", name: "Mây" },
        { id: "p-2", type: "FACEBOOK_PAGE", name: "Gió" },
      ],
    });

    expect(
      screen.getByRole("tab", { name: /accounts.create.steps.import/ }),
    ).toBeInTheDocument();
    expect(await screen.findByTestId("import-step")).toHaveTextContent(
      "p-1,p-2",
    );
    await userEvent.click(screen.getByRole("button", { name: "import-done" }));

    expect(await screen.findByTestId("link-agent-step")).toHaveTextContent(
      "p-1,p-2",
    );
    expect(routeModal.handleSuccess).not.toHaveBeenCalled();
  });

  it("closes when nothing connected can take an agent", async () => {
    routeModal.handleSuccess.mockReset();
    await connectFacebook({
      id: "u-1",
      type: "FACEBOOK_ACCOUNT",
      name: "Lan",
      pages: [],
    });

    expect(routeModal.handleSuccess).toHaveBeenCalled();
    expect(screen.queryByTestId("link-agent-step")).not.toBeInTheDocument();
  });
});

// A Page already connected in another workspace is not connected here; the
// result card still lists it, marked failed, so the user knows why.
describe("AccountCreateForm: Pages another workspace has", () => {
  const showResult = async (data: A) => {
    previewMutateAsync.mockResolvedValue(PREVIEW);
    confirmMutateAsync.mockResolvedValue(data);
    const user = userEvent.setup();
    render(
      <TooltipProvider>
        <AccountCreateForm />
      </TooltipProvider>,
    );
    await user.click(screen.getByText("Facebook"));
    await oauthLogin.props.onSuccess({ code: "FBcode" });
    await user.click(await screen.findByRole("button", { name: /pick-done/ }));
    return user;
  };

  it("names the workspace that already has a skipped Page", async () => {
    const user = await showResult({
      id: "u-1",
      type: "FACEBOOK_ACCOUNT",
      name: "Lan",
      pages: [{ id: "p-1", type: "FACEBOOK_PAGE", name: "Mây" }],
      skippedPages: [
        {
          externalId: "p-9",
          type: "FACEBOOK_PAGE",
          name: "Biển",
          workspace: { name: "Shop Mẹ" },
        },
      ],
    });

    expect(await screen.findByText("Mây")).toBeInTheDocument();
    expect(screen.getByText("Biển")).toBeInTheDocument();
    // The channel shows by logo and name, as in the accounts table.
    expect(screen.queryByText("FACEBOOK_PAGE")).not.toBeInTheDocument();
    expect(screen.getAllByText("Facebook").length).toBeGreaterThan(1);
    // The card itself says which workspace holds the Page, not only the hover.
    expect(
      screen.getByText("accounts.link.success.linkedElsewhereIn Shop Mẹ"),
    ).toBeInTheDocument();
    const failed = screen.getByText("accounts.link.success.failed");
    await user.hover(failed);
    expect(
      (await screen.findAllByText("accounts.link.success.linkedElsewhere"))
        .length,
    ).toBeGreaterThan(0);
  });

  it("tells the user to unlink the login's Pages, not the login itself", async () => {
    const user = await showResult({
      id: "",
      type: "FACEBOOK_ACCOUNT",
      name: "Lan",
      pages: [],
      skippedPages: [
        {
          externalId: "u-1",
          type: "FACEBOOK_ACCOUNT",
          name: "Lan",
          workspace: { name: "Shop Mẹ" },
        },
      ],
    });

    expect(await screen.findByText("Lan")).toBeInTheDocument();
    const failed = screen.getByText("accounts.link.success.failed");
    await user.hover(failed);
    expect(
      (await screen.findAllByText("accounts.link.success.linkedElsewhereLogin"))
        .length,
    ).toBeGreaterThan(0);
  });

  it("hides the personal profile when every Page was skipped", async () => {
    await showResult({
      id: "u-1",
      type: "FACEBOOK_ACCOUNT",
      name: "Lan",
      pages: [],
      skippedPages: [
        { externalId: "p-9", type: "FACEBOOK_PAGE", name: "Biển" },
      ],
    });

    expect(await screen.findByText("Biển")).toBeInTheDocument();
    expect(screen.queryByText("Lan")).not.toBeInTheDocument();
  });
});

describe("AccountCreateForm: Threads", () => {
  it("warns that Threads answers are public replies, then opens Threads Login", async () => {
    const user = userEvent.setup();
    render(<AccountCreateForm />);

    await user.click(screen.getByText("Threads"));
    expect(
      screen.getByText("accounts.create.connect.threads.notice"),
    ).toBeTruthy();

    await user.click(screen.getByRole("checkbox"));
    await user.click(
      screen.getByRole("button", { name: "accounts.create.connect.cta" }),
    );
    expect(oauthLogin.platform).toBe("THREADS_ACCOUNT");
    expect(oauthLogin.handleLinkClick).toHaveBeenCalled();
  });

  it("shows no Threads notice for other platforms", async () => {
    const user = userEvent.setup();
    render(<AccountCreateForm />);

    await user.click(screen.getByText("WhatsApp"));
    expect(
      screen.queryByText("accounts.create.connect.threads.notice"),
    ).toBeNull();
  });
});

// The MCP channel tools hand out /accounts/create?platform=..., so the dialog
// can open straight on the connect step for that platform.
describe("AccountCreateForm: platform from the link", () => {
  it("opens on the connect step for the platform it was given", () => {
    render(<AccountCreateForm initialPlatform="FACEBOOK_ACCOUNT" />);

    expect(oauthLogin.platform).toBe("FACEBOOK_ACCOUNT");
    expect(screen.queryByText("accounts.create.platform.title")).toBeNull();
  });

  it("starts at the platform list for a platform it cannot connect", () => {
    oauthLogin.platform = undefined;
    render(<AccountCreateForm initialPlatform="TIKTOK_SHOP" />);

    expect(oauthLogin.platform).toBeUndefined();
    expect(screen.getByText("accounts.create.platform.title")).toBeTruthy();
  });
});
