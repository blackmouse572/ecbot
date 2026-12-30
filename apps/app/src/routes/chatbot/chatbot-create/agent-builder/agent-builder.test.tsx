import { createProfile } from "@repo/agent-blueprint";
import { TooltipProvider } from "@medusajs/ui";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analytics } from "@/analytics";
import { AgentBuilder } from "./agent-builder";

// Same pattern as `hooks/use-media-query.test.ts`: stub `window.matchMedia`
// to pin the viewport the test exercises (desktop vs. mobile test panel).
const mockMatchMedia = (matches: boolean) => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
};

// A matchMedia stub whose result can flip live and notify useMediaQuery's
// "change" listener, to simulate actually crossing the md breakpoint.
const mockMatchMediaToggleable = (initial: boolean) => {
  let matches = initial;
  let onChange: (() => void) | null = null;
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      get matches() {
        return matches;
      },
      addEventListener: (_event: string, cb: () => void) => {
        onChange = cb;
      },
      removeEventListener: () => {
        onChange = null;
      },
    })),
  );
  return {
    flip: () => {
      matches = !matches;
      onChange?.();
    },
  };
};

const testPanelMounts = vi.fn();

const create = vi.fn();
const update = vi.fn();
const suggest = vi.fn();
const warm = vi.fn();
const chatbot = vi.fn();
const activate = vi.fn();
const toastError = vi.fn();
const unlinkAccounts = vi.fn();
const linkAccount = vi.fn();
const linkChatbotAccount = vi.fn();
const unlinkChatbotAccount = vi.fn();
const provisionWebsiteWidget = vi.fn();
const oAuthLoginClick = vi.fn();
const setCloseOnEscape = vi.fn();
const prompt = vi.fn();
const prefillAccount = vi.fn();
const learnAccounts = vi.fn();
const learnRun = vi.fn();
const learnRuns = vi.fn();
const startLearn = vi.fn();
const cancelLearn = vi.fn();
const linkLearnRun = vi.fn();
const closeModal = vi.fn();

// `to-chatbot-payload.ts` pulls in `../../constants`, which imports `@/i18n`
// and initializes it with the real translation resources. Mocking
// `react-i18next` here (the same pattern used across the app's other tests,
// e.g. `routes/profile/sessions/sessions.test.tsx`) keeps `t()` returning
// raw keys so assertions can target them directly.
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
  initReactI18next: { type: "3rdParty", init: () => {} },
  Trans: ({ i18nKey }: { i18nKey: string }) => i18nKey,
}));

vi.mock("@/hooks/api", () => ({
  useCreateChatbot: () => ({ mutateAsync: create }),
  useUpdateChatbot: () => ({ mutateAsync: update }),
  useToggleChatbotActivate: () => ({ mutateAsync: activate, isPending: false }),
  useChatbot: (...args: unknown[]) => chatbot(...args),
  useAccount: (...args: unknown[]) => prefillAccount(...args),
  // The channels question mounts ChannelConnect once it's reached; these
  // stubs keep the rest of this suite (which isn't exercising channel
  // connect behavior) from hitting the real account hooks and their
  // QueryClient/workspace requirements. channel-connect.test.tsx covers the
  // actual connect behavior with its own, more specific mocks.
  useUnlinkAccounts: (...args: unknown[]) => unlinkAccounts(...args),
  useLinkAccount: () => ({ mutateAsync: linkAccount, isPending: false }),
  usePreviewAccountLink: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useConfirmAccountLink: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useChannelQuota: () => ({ full: false, limit: null }),
  useLinkChatbotAccount: () => ({
    mutateAsync: linkChatbotAccount,
    isPending: false,
  }),
  useUnlinkChatbotAccount: () => ({
    mutateAsync: unlinkChatbotAccount,
    isPending: false,
  }),
  useProvisionWebsiteWidget: () => ({
    mutateAsync: provisionWebsiteWidget,
    isPending: false,
  }),
  // The first step lists the channels a learn run can read.
  useAccounts: () => ({ accounts: learnAccounts(), isLoading: false }),
  useAgentLearnRuns: () => ({ runs: learnRuns(), isLoading: false }),
  useAgentLearnRun: (id: string | null) => ({ run: id ? learnRun(id) : null }),
  useStartAgentLearn: () => ({ mutate: startLearn, isPending: false }),
  useCancelAgentLearn: () => ({ mutate: cancelLearn, isPending: false }),
  useLinkLearnRunChatbot: () => ({ mutate: linkLearnRun, isPending: false }),
  isLearnRunOpen: (run?: { status: string } | null) =>
    run?.status === "QUEUED" || run?.status === "RUNNING",
}));
vi.mock("@/hooks/api/orders", () => ({
  useOrderSettings: () => ({ enabled: true }),
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "ws" }),
}));
vi.mock("@/hooks/use-oauth-login", () => ({
  useOAuthLogin: () => ({ handleLinkClick: oAuthLoginClick }),
}));
vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return {
    ...actual,
    toast: {
      ...actual.toast,
      error: (...args: unknown[]) => toastError(...args),
    },
    usePrompt: () => prompt,
  };
});
vi.mock("@/hooks/api/agent-builder", () => ({
  useAgentBuilderSuggest: () => ({ mutateAsync: suggest, isPending: false }),
  useAgentBuilderWarm: () => ({ mutate: warm }),
}));
// Nothing is suggested unless a test says so, so the ask to activate comes
// straight after the channel step.
const suggestions = vi.hoisted(() => ({ skills: [] as { id: string }[] }));
vi.mock(
  "@/routes/chatbot/components/skill-recommendations/use-skill-recommendations",
  () => ({
    useSkillRecommendations: () => ({
      skills: suggestions.skills,
      tools: [],
      isLoading: false,
      isError: false,
    }),
  }),
);
vi.mock(
  "@/routes/chatbot/components/skill-recommendations/skill-recommendations",
  () => ({
    SkillRecommendations: ({ onDone }: { onDone: (n: number) => void }) => (
      <button type="button" onClick={() => onDone(2)}>
        add suggested
      </button>
    ),
  }),
);
vi.mock("./components/test-panel", () => ({
  TestPanel: ({ chatbotId }: { chatbotId: string | null }) => {
    useEffect(() => {
      testPanelMounts();
    }, []);
    return <div data-testid="test-panel">{chatbotId ?? "locked"}</div>;
  },
}));
vi.mock("@/components/modals", () => ({
  RouteFocusModal: {
    Header: ({ children }: never) => <div>{children}</div>,
    Body: ({ children }: never) => <div>{children}</div>,
    Title: ({ children }: never) => (
      <div data-testid="modal-title">{children}</div>
    ),
  },
  useRouteModal: () => ({ setCloseOnEscape, handleSuccess: closeModal }),
}));

const renderBuilder = (path = "/ws/chatbot/create") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AgentBuilder />
    </MemoryRouter>,
  );

// Answers the open question with whatever makes it valid, then clicks Next.
// The ask to activate after the channel step is answered with "later".
async function answerCurrent() {
  const later = screen.queryByRole("button", {
    name: "agentBuilder.ui.activateLater",
  });
  if (later) return userEvent.click(later);
  const text = screen.queryByRole("textbox", {
    name: /agentBuilder\.(questions|facts)/,
  });
  if (text && !(text as HTMLInputElement).value)
    await userEvent.type(text, "Lotus");
  await userEvent.click(screen.getByRole("button", { name: "actions.next" }));
}

const pickBeautyTemplate = async () => {
  await userEvent.click(
    screen.getByRole("button", { name: "agentBuilder.types.beauty" }),
  );
  // The hero hands off to the thread through an exit animation.
  await screen.findByRole("button", { name: "actions.next" });
};

// The full question set makes the end-to-end flows longer than the 5s default.
vi.setConfig({ testTimeout: 15_000 });

// The channels question comes last, after every other question.
async function answerUntilChannels() {
  for (
    let i = 0;
    i < 30 &&
    !screen.queryByRole("button", { name: "agentBuilder.ui.connectLater" });
    i++
  ) {
    await answerCurrent();
  }
  await screen.findByRole("button", { name: "agentBuilder.ui.connectLater" });
}

// Before the suggestions, the builder asks what the shop already uses.
async function skipUses() {
  await screen.findByText("skillRecommendations.usesAsk");
  await userEvent.click(screen.getByRole("button", { name: "actions.skip" }));
}

// The draft is created once agentName (step 3) is answered: businessName,
// then agentName, both text questions that answerCurrent fills with "Lotus".
async function answerToAgentName() {
  await answerCurrent(); // businessName
  await answerCurrent(); // agentName
}

describe("AgentBuilder", () => {
  beforeEach(() => {
    create.mockReset().mockResolvedValue({ data: { data: { id: "bot-1" } } });
    update.mockReset().mockResolvedValue({});
    suggest.mockReset();
    warm.mockReset();
    chatbot.mockReset().mockReturnValue({ chatbot: undefined });
    prefillAccount
      .mockReset()
      .mockReturnValue({ account: undefined, isError: false });
    activate.mockReset().mockResolvedValue({});
    toastError.mockReset();
    testPanelMounts.mockReset();
    unlinkAccounts.mockReset().mockReturnValue({ accounts: [] });
    linkAccount.mockReset();
    linkChatbotAccount.mockReset();
    unlinkChatbotAccount.mockReset();
    provisionWebsiteWidget.mockReset();
    oAuthLoginClick.mockReset();
    setCloseOnEscape.mockReset();
    learnAccounts.mockReset().mockReturnValue([]);
    learnRun.mockReset().mockReturnValue(null);
    learnRuns.mockReset().mockReturnValue([]);
    startLearn.mockReset();
    cancelLearn.mockReset();
    linkLearnRun.mockReset();
    closeModal.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("the hero (step 0)", () => {
    it("shows the title, subtitle, a large input and template cards", () => {
      renderBuilder();
      expect(
        screen.getByRole("heading", { name: "agentBuilder.ui.heroTitle" }),
      ).toBeInTheDocument();
      expect(
        screen.getByText("agentBuilder.ui.heroSubtitle"),
      ).toBeInTheDocument();
      const input = screen.getByPlaceholderText(
        "agentBuilder.ui.startPlaceholder",
      );
      expect(input).toHaveAttribute("rows", "4");
      expect(
        screen.getByRole("button", { name: "agentBuilder.types.beauty" }),
      ).toBeInTheDocument();
    });

    it("titles the dialog for screen readers and labels the send button in the UI language", () => {
      renderBuilder();
      expect(screen.getByTestId("modal-title")).toHaveTextContent(
        "agentBuilder.ui.title",
      );
      expect(
        screen.getByRole("button", { name: "actions.send" }),
      ).toBeInTheDocument();
    });

    it("starts that template when a card is clicked", async () => {
      renderBuilder();
      await pickBeautyTemplate();
      // The template already chose the business type (section B), so it asks
      // for the business name next instead of asking the type again.
      expect(
        screen.getByRole("textbox", {
          name: "agentBuilder.questions.businessName.title",
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByText("agentBuilder.groups.identity"),
      ).toBeInTheDocument();
    });
  });

  describe("learning from channels (step 1)", () => {
    const page = { id: "acc-1", name: "Mộc Skincare", type: "FACEBOOK_PAGE" };

    it("lists the readable channels instead of the hero, and hides others", () => {
      learnAccounts.mockReturnValue([
        page,
        { id: "acc-2", name: "Mộc Zalo", type: "ZALO_PAGE" },
      ]);
      renderBuilder();
      expect(
        screen.getByRole("heading", { name: "agentBuilder.learn.pickTitle" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Mộc Skincare")).toBeInTheDocument();
      expect(screen.queryByText("Mộc Zalo")).not.toBeInTheDocument();
    });

    it("starts a run with the ticked channels and shows its steps", async () => {
      learnAccounts.mockReturnValue([page]);
      startLearn.mockImplementation((_body, opts) =>
        opts.onSuccess({ id: "run-1" }),
      );
      learnRun.mockReturnValue({
        id: "run-1",
        status: "RUNNING",
        step: "extract",
        accountIds: ["acc-1"],
        sources: [],
      });
      renderBuilder();
      const next = screen.getByRole("button", {
        name: "agentBuilder.learn.next",
      });
      // The agent name is the one answer needed before it is made.
      expect(next).toBeDisabled();
      await userEvent.type(
        screen.getByLabelText("agentBuilder.learn.nameLabel"),
        " Linh ",
      );
      await userEvent.click(next);
      expect(startLearn).toHaveBeenCalledWith(
        { accountIds: ["acc-1"], agentName: "Linh" },
        expect.anything(),
      );
      expect(
        await screen.findByText("agentBuilder.learn.steps.extract"),
      ).toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", { name: "agentBuilder.learn.closeNotify" }),
      );
      expect(closeModal).toHaveBeenCalled();
    });

    it("opens a finished run's draft with a source tag on each learned answer", async () => {
      learnAccounts.mockReturnValue([page]);
      learnRun.mockReturnValue({
        id: "run-1",
        status: "DONE",
        accountIds: ["acc-1"],
        sources: [
          {
            accountId: "acc-1",
            name: "Mộc Skincare",
            platform: "FACEBOOK_PAGE",
          },
        ],
        draft: {
          answers: {
            business_type: {
              type: "choice",
              choice: "beauty",
              confidence: 0.97,
            },
          },
          facts: {
            business_name: {
              value: "Mộc Skincare",
              quote: "Mộc Skincare, mỹ phẩm thiên nhiên",
              source: "page",
              accountId: "acc-1",
              escalated: false,
            },
          },
          greeting: "",
          escalated: [],
        },
      });
      const capture = vi.spyOn(analytics, "captureOnce");
      renderBuilder("/ws/chatbot/create?learnRun=run-1");
      // L4: one sheet, known answers on top as table rows with their source.
      expect(
        await screen.findByRole("heading", {
          name: "agentBuilder.learn.sheetTitle",
        }),
      ).toBeInTheDocument();
      expect(screen.queryByText("agentBuilder.learn.learned")).toBeNull();
      const identity = screen.getByRole("region", {
        name: "agentBuilder.groups.identity",
      });
      expect(
        within(identity).getByRole("button", {
          name: "agentBuilder.learn.sourcePage",
        }),
      ).toBeInTheDocument();
      expect(capture).toHaveBeenCalledWith(
        "agent_learn_draft_opened:run-1",
        "agent_learn_draft_opened",
        { facts: 1, channel_count: 1 },
      );
      expect(
        within(identity).getAllByRole("button", {
          name: /^agentBuilder\.learn\.editRow: /,
        }).length,
      ).toBeGreaterThan(0);
      // What it couldn't learn waits on the owner, marked orange.
      expect(
        screen.getByText("agentBuilder.learn.needsYou"),
      ).toBeInTheDocument();
    });

    const doneRun = (extra: Record<string, unknown> = {}) => ({
      id: "run-1",
      status: "DONE",
      accountIds: ["acc-1"],
      sources: [
        { accountId: "acc-1", name: "Mộc Skincare", platform: "FACEBOOK_PAGE" },
      ],
      draft: {
        answers: {
          business_type: { type: "choice", choice: "beauty", confidence: 0.97 },
        },
        facts: {},
        greeting: "",
        escalated: [],
      },
      ...extra,
    });

    it("saves the draft agent on the run, and keeps a Page another agent uses quiet", async () => {
      learnAccounts.mockReturnValue([page]);
      learnRun.mockReturnValue(doneRun());
      linkChatbotAccount.mockResolvedValue({
        data: {
          data: {
            linked: [],
            skipped: [{ id: "acc-1", name: "Mộc Skincare" }],
          },
        },
      });
      renderBuilder("/ws/chatbot/create?learnRun=run-1");
      await screen.findByRole("heading", { level: 2 });
      await answerCurrent(); // businessName
      await answerCurrent(); // agentName, creates the draft
      await waitFor(() =>
        expect(linkLearnRun).toHaveBeenCalledWith({
          id: "run-1",
          chatbotId: "bot-1",
        }),
      );
      await waitFor(() =>
        expect(linkChatbotAccount).toHaveBeenCalledWith({
          accounts: ["acc-1"],
        }),
      );
      expect(toastError).not.toHaveBeenCalled();
    });

    it("creates the draft at once with the name typed before learning", async () => {
      learnAccounts.mockReturnValue([page]);
      learnRun.mockReturnValue(doneRun({ agentName: "Linh" }));
      renderBuilder("/ws/chatbot/create?learnRun=run-1");
      await waitFor(() => expect(create).toHaveBeenCalledOnce());
      expect(create.mock.calls[0][0]).toMatchObject({
        agentProfile: expect.objectContaining({
          agentName: "Linh",
          answered: expect.arrayContaining(["agentName"]),
        }),
      });
      expect(
        await screen.findByText("agentBuilder.ui.createdTitle"),
      ).toBeInTheDocument();
    });

    it("opens a known row to edit while the ask to activate waits", async () => {
      learnAccounts.mockReturnValue([page]);
      learnRun.mockReturnValue(doneRun({ agentName: "Linh" }));
      renderBuilder("/ws/chatbot/create?learnRun=run-1");
      await screen.findByRole("heading", { level: 2 });
      // Skip every open question (and the uses turn) until the ask shows.
      for (let i = 0; i < 40; i++) {
        const skip =
          screen.queryByRole("button", { name: "actions.skip" }) ??
          screen.queryByRole("button", {
            name: "agentBuilder.ui.connectLater",
          });
        if (!skip) break;
        await userEvent.click(skip);
      }
      expect(
        await screen.findByText("agentBuilder.ui.activateAsk"),
      ).toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", { name: /editRow: Linh$/ }),
      );
      expect(
        await screen.findByRole("textbox", {
          name: "agentBuilder.questions.agentName.title",
        }),
      ).toHaveValue("Linh");
    });

    it("lets a learned draft go live from the bar, with only a name", async () => {
      learnAccounts.mockReturnValue([page]);
      learnRun.mockReturnValue(doneRun({ agentName: "Linh" }));
      renderBuilder("/ws/chatbot/create?learnRun=run-1");
      const turnOn = await screen.findByRole("button", {
        name: "agentBuilder.learn.activate",
      });
      // Rows use short labels, the open question no chat bubble.
      expect(
        screen.getByText("agentBuilder.questions.agentName.label"),
      ).toBeInTheDocument();
      await userEvent.click(turnOn);
      await waitFor(() =>
        expect(activate).toHaveBeenCalledWith(
          expect.objectContaining({ active: true }),
        ),
      );
    });

    it("opens the agent already made from a run instead of a new draft", async () => {
      learnAccounts.mockReturnValue([page]);
      learnRun.mockReturnValue(doneRun({ chatbotId: "bot-9" }));
      render(
        <MemoryRouter initialEntries={["/ws/chatbot/create?learnRun=run-1"]}>
          <Routes>
            <Route path="/ws/chatbot/create" element={<AgentBuilder />} />
            <Route path="/ws/chatbot/:id" element={<p>agent page</p>} />
          </Routes>
        </MemoryRouter>,
      );
      expect(await screen.findByText("agent page")).toBeInTheDocument();
      expect(create).not.toHaveBeenCalled();
    });

    it("marks a channel another agent answers on, but still lets it be picked", async () => {
      learnAccounts.mockReturnValue([
        { ...page, chatbot: { id: "bot-x", name: "Ecbot Assistant" } },
      ]);
      render(
        <TooltipProvider>
          <MemoryRouter>
            <AgentBuilder />
          </MemoryRouter>
        </TooltipProvider>,
      );
      expect(
        screen.getByRole("img", { name: "agentBuilder.learn.inUse" }),
      ).toBeInTheDocument();
      await userEvent.type(
        screen.getByLabelText("agentBuilder.learn.nameLabel"),
        "Linh",
      );
      expect(
        screen.getByRole("button", { name: "agentBuilder.learn.next" }),
      ).toBeEnabled();
    });

    it("pages the channels five at a time and finds one by name", async () => {
      learnAccounts.mockReturnValue(
        Array.from({ length: 7 }, (_, i) => ({
          ...page,
          id: `acc-${i}`,
          name: `Trang ${i}`,
        })),
      );
      renderBuilder();
      expect(screen.getByText("Trang 4")).toBeInTheDocument();
      expect(screen.queryByText("Trang 5")).not.toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", { name: "agentBuilder.learn.nextPage" }),
      );
      expect(screen.getByText("Trang 6")).toBeInTheDocument();
      expect(screen.queryByText("Trang 0")).not.toBeInTheDocument();
      await userEvent.type(
        screen.getByRole("searchbox", { name: "agentBuilder.learn.search" }),
        "trang 2",
      );
      expect(screen.getByText("Trang 2")).toBeInTheDocument();
      expect(screen.queryByText("Trang 6")).not.toBeInTheDocument();
    });

    const running = {
      id: "run-1",
      status: "RUNNING",
      step: "read",
      accountIds: ["acc-1"],
      sources: [],
    };

    it("does not offer to learn from a channel a run can't read", () => {
      learnAccounts.mockReturnValue([
        page,
        { id: "acc-3", name: "@moc", type: "INSTAGRAM_PAGE" },
      ]);
      renderBuilder("/ws/chatbot/create?accountId=zalo-1");
      expect(
        screen.getByRole("button", { name: "agentBuilder.learn.next" }),
      ).toBeDisabled();
      expect(
        screen.queryByText("agentBuilder.learn.current"),
      ).not.toBeInTheDocument();
    });

    it("reopens the workspace's open run", async () => {
      learnAccounts.mockReturnValue([page]);
      learnRuns.mockReturnValue([running]);
      learnRun.mockReturnValue(running);
      renderBuilder();
      expect(
        await screen.findByText("agentBuilder.learn.steps.read"),
      ).toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", { name: "agentBuilder.learn.stop" }),
      );
      expect(cancelLearn).toHaveBeenCalledWith("run-1", expect.anything());
    });

    it("says why a run failed, and offers no retry when tokens ran out", async () => {
      learnAccounts.mockReturnValue([page]);
      learnRun.mockReturnValue({
        ...running,
        status: "FAILED",
        error: "NO_TOKENS",
      });
      renderBuilder("/ws/chatbot/create?learnRun=run-1");
      expect(
        await screen.findByText("agentBuilder.learn.failed.NO_TOKENS"),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "agentBuilder.learn.retry" }),
      ).not.toBeInTheDocument();
    });

    it("retries a failed run with the same channels", async () => {
      learnAccounts.mockReturnValue([page]);
      learnRun.mockReturnValue({
        ...running,
        status: "FAILED",
        error: "AI_FAILED",
      });
      renderBuilder("/ws/chatbot/create?learnRun=run-1");
      await userEvent.click(
        await screen.findByRole("button", { name: "agentBuilder.learn.retry" }),
      );
      expect(startLearn).toHaveBeenCalledWith(
        { accountIds: ["acc-1"] },
        expect.anything(),
      );
    });

    it("links the channels a run read to the draft once it exists", async () => {
      learnAccounts.mockReturnValue([page]);
      linkChatbotAccount.mockResolvedValue({
        data: { data: { linked: ["acc-1"] } },
      });
      learnRun.mockReturnValue({
        ...running,
        status: "DONE",
        sources: [
          {
            accountId: "acc-1",
            name: "Mộc Skincare",
            platform: "FACEBOOK_PAGE",
          },
        ],
        draft: {
          answers: {
            business_type: {
              type: "choice",
              choice: "beauty",
              confidence: 0.97,
            },
          },
          facts: {},
          greeting: "",
          escalated: [],
        },
      });
      renderBuilder("/ws/chatbot/create?learnRun=run-1");
      await screen.findByRole("heading", { level: 2 });
      for (let i = 0; i < 5 && !create.mock.calls.length; i++)
        await answerCurrent();
      await waitFor(() =>
        expect(linkChatbotAccount).toHaveBeenCalledWith({
          accounts: ["acc-1"],
        }),
      );
    });

    it("falls back to the hero when the owner would rather describe the shop", async () => {
      learnAccounts.mockReturnValue([page]);
      renderBuilder();
      await userEvent.click(
        screen.getByRole("button", {
          name: "agentBuilder.learn.describeInstead",
        }),
      );
      expect(
        await screen.findByRole("heading", {
          name: "agentBuilder.ui.heroTitle",
        }),
      ).toBeInTheDocument();
    });
  });

  describe("arriving from the welcome screen", () => {
    it("starts the chosen template with the business name filled in", async () => {
      renderBuilder(
        "/ws/chatbot/create?template=beauty&businessName=Lotus%20Spa",
      );
      expect(
        await screen.findByRole("textbox", {
          name: "agentBuilder.questions.businessName.title",
        }),
      ).toHaveValue("Lotus Spa");
      expect(
        screen.getByText("agentBuilder.ui.templateAnswer"),
      ).toBeInTheDocument();
    });

    it("keeps the shop name when the owner picked Other and describes the business", async () => {
      suggest.mockResolvedValue({
        businessType: { value: "beauty", confidence: 0.95 },
        personality: null,
        formality: null,
        goals: {},
        rules: {},
      });
      renderBuilder("/ws/chatbot/create?businessName=Lotus%20Spa");
      await userEvent.type(
        screen.getByPlaceholderText("agentBuilder.ui.startPlaceholder"),
        "Nail spa in Da Nang{enter}",
      );
      // The type was suggested with confidence, so it is answered, not asked.
      expect(
        await screen.findByRole("textbox", {
          name: "agentBuilder.questions.businessName.title",
        }),
      ).toHaveValue("Lotus Spa");
    });

    it("shows the hero when the template is not one the builder knows", () => {
      renderBuilder("/ws/chatbot/create?template=nope&businessName=Lotus");
      expect(
        screen.getByRole("heading", { name: "agentBuilder.ui.heroTitle" }),
      ).toBeInTheDocument();
    });
  });

  describe("turning the agent on", () => {
    // The last step asks to activate, once every answer is in.
    it("asks whether to activate once the channels are answered", async () => {
      renderBuilder();
      await pickBeautyTemplate();
      await answerUntilChannels();
      expect(
        screen.queryByRole("button", { name: "agentBuilder.ui.activateNow" }),
      ).not.toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", { name: "agentBuilder.ui.connectLater" }),
      );
      await skipUses();

      expect(
        await screen.findByText("agentBuilder.ui.activateAsk"),
      ).toBeInTheDocument();
      // Nothing else is asked.
      expect(
        screen.queryByRole("button", { name: "actions.next" }),
      ).not.toBeInTheDocument();

      await userEvent.click(
        screen.getByRole("button", { name: "agentBuilder.ui.activateNow" }),
      );

      expect(activate).toHaveBeenCalledWith({ id: "bot-1", active: true });
      await screen.findByText("agentBuilder.ui.finished");
      // No channel was connected, so the live agent offers one.
      expect(
        screen.getByRole("link", { name: "actions.connectChannel" }),
      ).toHaveAttribute("href", "/ws/accounts/create");
      // The owner can open the live agent's details page from the result.
      expect(
        screen.getByRole("link", { name: "agentBuilder.ui.viewAgent" }),
      ).toHaveAttribute("href", "/ws/chatbot/bot-1");
      expect(
        screen.queryByRole("button", { name: "agentBuilder.ui.activateNow" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "actions.next" }),
      ).not.toBeInTheDocument();
    });

    it("suggests skills before asking to activate", async () => {
      suggestions.skills = [{ id: "t1" }];
      renderBuilder();
      await pickBeautyTemplate();
      await answerUntilChannels();
      await userEvent.click(
        screen.getByRole("button", { name: "agentBuilder.ui.connectLater" }),
      );
      await skipUses();

      expect(
        await screen.findByText("skillRecommendations.intro"),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("agentBuilder.ui.activateAsk"),
      ).not.toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", { name: "add suggested" }),
      );

      expect(
        await screen.findByText("agentBuilder.ui.activateAsk"),
      ).toBeInTheDocument();
      expect(
        screen.getByText("skillRecommendations.answerAdded"),
      ).toBeInTheDocument();
      suggestions.skills = [];
    });

    it("asks how the agent talks before its channels", async () => {
      renderBuilder();
      await pickBeautyTemplate();
      await answerUntilChannels();
      // The answers stay in the thread above the channel turn.
      for (const group of [
        "agentBuilder.groups.essence",
        "agentBuilder.groups.process",
        "agentBuilder.groups.rules",
        "agentBuilder.groups.interaction",
      ]) {
        expect(screen.getByText(group)).toBeInTheDocument();
      }
    });

    it("keeps the agent off and offers to activate later", async () => {
      renderBuilder();
      await pickBeautyTemplate();
      await answerUntilChannels();
      await userEvent.click(
        screen.getByRole("button", { name: "agentBuilder.ui.connectLater" }),
      );
      await skipUses();

      await userEvent.click(
        await screen.findByRole("button", {
          name: "agentBuilder.ui.activateLater",
        }),
      );

      expect(activate).not.toHaveBeenCalled();
      expect(
        screen.getByText("agentBuilder.ui.activateLater"),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "agentBuilder.ui.finish" }),
      ).toBeInTheDocument();
    });
  });

  it("asks a likely business type with the suggestion badge", async () => {
    suggest.mockResolvedValue({
      businessType: { value: "beauty", confidence: 0.7 },
      personality: null,
      formality: null,
      goals: {},
      rules: {},
      texts: {},
    });
    renderBuilder();
    await userEvent.type(
      screen.getByPlaceholderText("agentBuilder.ui.startPlaceholder"),
      "Nail spa in Da Nang{enter}",
    );
    await screen.findByText("agentBuilder.ui.check");
    expect(screen.getByText("agentBuilder.ui.suggested")).toBeInTheDocument();
  });

  it("wakes the AI service when the builder opens", () => {
    renderBuilder();
    expect(warm).toHaveBeenCalledTimes(1);
  });

  // #256: a clear description was asked all 24 questions again from the type.
  describe("starting from a description", () => {
    it("does not ask again what a sure suggestion read from it", async () => {
      suggest.mockResolvedValue({
        businessType: { value: "restaurant", confidence: 0.98 },
        personality: null,
        formality: null,
        goals: {},
        rules: {},
        texts: { business_name: "Mây", opening_hours: "7h đến 22h" },
      });
      renderBuilder();
      await userEvent.type(
        screen.getByPlaceholderText("agentBuilder.ui.startPlaceholder"),
        "Quán cà phê Mây, mở cửa 7h đến 22h{enter}",
      );
      expect(
        await screen.findByRole("textbox", {
          name: "agentBuilder.questions.agentName.title",
        }),
      ).toBeInTheDocument();
      expect(screen.getByText("agentBuilder.ui.suggested")).toBeInTheDocument();
      expect(
        screen.getByText(/agentBuilder.questions.businessName.lead/),
      ).toHaveTextContent("Mây");
      expect(
        screen.queryByRole("group", {
          name: "agentBuilder.questions.businessType.title",
        }),
      ).not.toBeInTheDocument();
      // Answers further down wait for their turn instead of piling up below the open question.
      expect(
        screen.queryByText("agentBuilder.facts.opening_hours.title"),
      ).not.toBeInTheDocument();
    });

    it("still picks the business type from plain words when the suggestion fails", async () => {
      suggest.mockRejectedValue(new Error("timeout"));
      renderBuilder();
      await userEvent.type(
        screen.getByPlaceholderText("agentBuilder.ui.startPlaceholder"),
        "Quán cà phê ở Đà Nẵng{enter}",
      );
      expect(
        await screen.findByRole("textbox", {
          name: "agentBuilder.questions.businessName.title",
        }),
      ).toBeInTheDocument();
      expect(screen.getByText("agentBuilder.ui.suggested")).toBeInTheDocument();
    });
  });

  it("keeps going with plain questions when the suggestion fails", async () => {
    suggest.mockRejectedValue(new Error("down"));
    renderBuilder();
    await userEvent.type(
      screen.getByPlaceholderText("agentBuilder.ui.startPlaceholder"),
      "something{enter}",
    );
    await screen.findByText("agentBuilder.ui.suggestFailed");
    expect(
      screen.getByRole("group", {
        name: "agentBuilder.questions.businessType.title",
      }),
    ).toBeInTheDocument();
  });

  it("shows a business-type icon on each businessType choice", async () => {
    suggest.mockRejectedValue(new Error("down"));
    renderBuilder();
    await userEvent.type(
      screen.getByPlaceholderText("agentBuilder.ui.startPlaceholder"),
      "something{enter}",
    );
    await screen.findByRole("group", {
      name: "agentBuilder.questions.businessType.title",
    });
    const radios = screen.getAllByRole("radio");
    expect(radios.length).toBeGreaterThan(0);
    for (const radio of radios) {
      expect(radio.closest("label")?.querySelector("svg")).toBeInTheDocument();
    }
  });

  it("shows a platform logo on each channel card (the channels turn connects real channels)", async () => {
    renderBuilder();
    await pickBeautyTemplate();
    await answerUntilChannels();
    await screen.findByText("agentBuilder.channels.messenger");
    for (const channel of [
      "messenger",
      "zalo",
      "telegram",
      "website",
      "instagram",
      "tiktok",
      "shopee",
      "wechat",
    ]) {
      const card = screen
        .getByText(`agentBuilder.channels.${channel}`)
        .closest("button");
      expect(card?.querySelector("img")).toBeInTheDocument();
    }
  });

  describe("a question turn", () => {
    it("shows the friendly ask on the left and the lead-in on the right for the current question", async () => {
      renderBuilder();
      await pickBeautyTemplate();
      expect(
        screen.getByText("agentBuilder.questions.businessName.ask"),
      ).toBeInTheDocument();
      expect(
        screen.getByText("agentBuilder.questions.businessName.lead"),
      ).toBeInTheDocument();
    });

    it("shows an answered step as the ask, then the lead-in and answer given", async () => {
      renderBuilder();
      await pickBeautyTemplate();
      await answerCurrent();
      const asked = screen.getByText("agentBuilder.questions.businessName.ask");
      const answered = screen.getByText(/Lotus/);
      expect(asked).toBeInTheDocument();
      expect(answered).toBeInTheDocument();
      expect(answered.textContent).toBe(
        "agentBuilder.questions.businessName.lead Lotus",
      );
      // The assistant "asked" bubble comes before the user "answered" bubble.
      expect(
        asked.compareDocumentPosition(answered) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
  });

  it("shows step 0 as a pair using the hero subtitle, and its answer bubble goes back to the hero", async () => {
    renderBuilder();
    await pickBeautyTemplate();
    expect(
      screen.getByText("agentBuilder.ui.heroSubtitle"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("agentBuilder.ui.templateAnswer"),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByText("agentBuilder.ui.templateAnswer"));
    expect(
      await screen.findByRole("heading", { name: "agentBuilder.ui.heroTitle" }),
    ).toBeInTheDocument();
  });

  it("updates the same draft instead of creating a second one after going back to the hero", async () => {
    renderBuilder();
    await pickBeautyTemplate();
    await answerToAgentName();
    await waitFor(() => expect(create).toHaveBeenCalledOnce());

    await userEvent.click(screen.getByText("agentBuilder.ui.templateAnswer"));
    await userEvent.click(
      await screen.findByRole("button", {
        name: "agentBuilder.types.restaurant",
      }),
    );
    await waitFor(() => expect(update).toHaveBeenCalled(), { timeout: 2000 });

    expect(create).toHaveBeenCalledOnce();
    expect(update.mock.calls[0][0]).toMatchObject({ id: "bot-1" });
    // The new start has no name yet, so it doesn't claim the agent is made.
    expect(
      screen.queryByText("agentBuilder.ui.createdTitle"),
    ).not.toBeInTheDocument();
  });

  it("creates an inactive draft once agentName (step 3) is answered, and unlocks the test panel", async () => {
    renderBuilder();
    await pickBeautyTemplate();
    await answerCurrent(); // businessName
    expect(create).not.toHaveBeenCalled();
    await answerCurrent(); // agentName
    await waitFor(() => expect(create).toHaveBeenCalledOnce());
    expect(create.mock.calls[0][0]).toMatchObject({
      status: "inactive",
      type: "beauty",
    });
    await waitFor(() =>
      expect(screen.getByTestId("test-panel")).toHaveTextContent("bot-1"),
    );
    // L4: right after the agent-name answer, with Để sau to the agent.
    const draftCreated = screen.getByText("agentBuilder.ui.createdTitle");
    expect(
      screen.getByRole("link", { name: "agentBuilder.ui.later" }),
    ).toHaveAttribute("href", expect.stringContaining("/bot-1"));
    const agentNameAnswer = screen.getByText(
      /agentBuilder.questions.agentName.lead/,
    );
    expect(
      agentNameAnswer.compareDocumentPosition(draftCreated) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("lets the user edit an earlier answer", async () => {
    renderBuilder();
    await pickBeautyTemplate();
    await answerCurrent();
    await userEvent.click(screen.getByText(/Lotus/));
    expect(
      screen.getByRole("textbox", {
        name: "agentBuilder.questions.businessName.title",
      }),
    ).toBeInTheDocument();
  });

  it("keeps a local answer through a hydrate refetch (e.g. after an autosave)", async () => {
    const original = createProfile("beauty", "en");
    original.businessName = "Lotus";
    const bot = (profile: typeof original) => ({
      id: "bot-9",
      status: "inactive",
      extraInstructions: "",
      agentProfile: profile,
    });

    chatbot.mockReturnValue({ chatbot: bot(original) });

    const route = "/ws/chatbot/create?chatbotId=bot-9";
    const { rerender } = render(
      <MemoryRouter initialEntries={[route]}>
        <AgentBuilder />
      </MemoryRouter>,
    );

    // Edit the (already-hydrated) businessName answer locally.
    await userEvent.click(await screen.findByText(/Lotus/));
    const input = screen.getByRole("textbox", {
      name: "agentBuilder.questions.businessName.title",
    });
    await userEvent.clear(input);
    await userEvent.type(input, "Lotus Spa");
    await userEvent.click(screen.getByRole("button", { name: "actions.next" }));
    expect(screen.getByText(/Lotus Spa$/)).toBeInTheDocument();

    // Simulate the refetch every debounced autosave triggers (same chatbot
    // id, a new object reference, still the last-saved server snapshot).
    chatbot.mockReturnValue({ chatbot: bot({ ...original }) });
    rerender(
      <MemoryRouter initialEntries={[route]}>
        <AgentBuilder />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Lotus Spa$/)).toBeInTheDocument();
    expect(screen.queryByText(/(?<!Spa )Lotus$/)).not.toBeInTheDocument();
  });

  it("does not retry a failed draft create until an answer changes the profile", async () => {
    create.mockReset().mockRejectedValue(new Error("down"));
    renderBuilder();
    await pickBeautyTemplate();
    await answerToAgentName();
    await waitFor(() => expect(create).toHaveBeenCalledOnce());
    await new Promise((r) => setTimeout(r, 100));
    expect(create).toHaveBeenCalledOnce();

    // Re-edit businessName so the payload actually changes (answering
    // channels with nothing selected would leave the payload identical).
    // Both businessName and agentName read "Lotus" at this point, so match
    // the businessName answer specifically.
    await userEvent.click(screen.getByText(/businessName\.lead Lotus/));
    const input = screen.getByRole("textbox", {
      name: "agentBuilder.questions.businessName.title",
    });
    await userEvent.type(input, " Spa");
    await userEvent.click(screen.getByRole("button", { name: "actions.next" }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
  });

  describe("on a hydrated builder chatbot", () => {
    const route = "/ws/chatbot/create?chatbotId=bot-9";
    const profile = { ...createProfile("beauty", "en"), businessName: "Lotus" };
    const bot = (extra: Record<string, unknown> = {}) => ({
      id: "bot-9",
      status: "inactive",
      extraInstructions: "",
      agentProfile: profile,
      updatedAt: "2026-09-24T00:00:00.000Z",
      ...extra,
    });
    const tree = () => (
      <MemoryRouter initialEntries={[route]}>
        <AgentBuilder />
      </MemoryRouter>
    );
    const renameTo = async (name: string) => {
      await userEvent.click(await screen.findByText(/Lotus/));
      const input = screen.getByRole("textbox", {
        name: "agentBuilder.questions.businessName.title",
      });
      await userEvent.clear(input);
      await userEvent.type(input, name);
      await userEvent.click(
        screen.getByRole("button", { name: "actions.next" }),
      );
    };
    const settle = () => new Promise((r) => setTimeout(r, 900));

    it("does not retry a failed autosave until an answer changes the profile", async () => {
      update.mockReset().mockRejectedValue(new Error("down"));
      chatbot.mockReturnValue({ chatbot: bot() });
      render(tree());
      await renameTo("Lotus Spa");
      await waitFor(() => expect(update).toHaveBeenCalledOnce());
      await settle();
      expect(update).toHaveBeenCalledOnce();

      await renameTo("Lotus Nails");
      await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
    });

    it("waits for the save in flight, so an older answer never lands after a newer one", async () => {
      let finishFirst!: () => void;
      update
        .mockReset()
        .mockReturnValueOnce(
          new Promise<void>((resolve) => {
            finishFirst = resolve;
          }),
        )
        .mockResolvedValue(undefined);
      chatbot.mockReturnValue({ chatbot: bot() });
      render(tree());

      await renameTo("Lotus Spa");
      await waitFor(() => expect(update).toHaveBeenCalledOnce());

      await userEvent.click(screen.getByText(/Lotus Spa$/));
      const input = screen.getByRole("textbox", {
        name: "agentBuilder.questions.businessName.title",
      });
      await userEvent.clear(input);
      await userEvent.type(input, "Lotus Nails");
      await userEvent.click(
        screen.getByRole("button", { name: "actions.next" }),
      );
      await settle();
      expect(update).toHaveBeenCalledOnce();

      await act(async () => finishFirst());
      await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
      expect(update.mock.calls[1][0].body.agentProfile.businessName).toBe(
        "Lotus Nails",
      );
    });

    // Changing the type resets the answers that depend on it, and autosave
    // would push that straight to a live bot, so it asks first.
    describe("changing the business type", () => {
      const changeTypeToFashion = async () => {
        await userEvent.click(await screen.findByText(/businessType\.lead/));
        await userEvent.click(
          screen.getByRole("radio", { name: /agentBuilder\.types\.fashion/ }),
        );
        await userEvent.click(
          screen.getByRole("button", { name: "actions.next" }),
        );
      };

      it("asks first on a live bot, and keeps the old type when cancelled", async () => {
        prompt.mockReset().mockResolvedValue(false);
        chatbot.mockReturnValue({ chatbot: bot({ status: "active" }) });
        render(tree());

        await changeTypeToFashion();

        await waitFor(() => expect(prompt).toHaveBeenCalledOnce());
        expect(prompt.mock.calls[0][0]).toMatchObject({
          title: "agentBuilder.ui.changeTypeTitle",
        });
        await settle();
        expect(update).not.toHaveBeenCalled();
      });

      it("applies the new type on a live bot once confirmed", async () => {
        prompt.mockReset().mockResolvedValue(true);
        chatbot.mockReturnValue({ chatbot: bot({ status: "active" }) });
        render(tree());

        await changeTypeToFashion();

        await waitFor(() => expect(update).toHaveBeenCalled());
        expect(
          update.mock.calls.at(-1)?.[0].body.agentProfile.businessType,
        ).toBe("fashion");
      });

      it("does not ask on a draft that is not live yet", async () => {
        prompt.mockReset();
        chatbot.mockReturnValue({ chatbot: bot() });
        render(tree());

        await changeTypeToFashion();

        await waitFor(() => expect(update).toHaveBeenCalled());
        expect(prompt).not.toHaveBeenCalled();
      });
    });

    it("sends no update when a refetch only changes read-only fields", async () => {
      chatbot.mockReturnValue({ chatbot: bot() });
      const { rerender } = render(tree());
      chatbot.mockReturnValue({
        chatbot: bot({ updatedAt: "2026-09-24T01:00:00.000Z" }),
      });
      rerender(tree());
      await settle();
      expect(update).not.toHaveBeenCalled();
    });

    // Fix round 3, item 3: hydrating a chatbot that already has linked
    // accounts must never reintroduce them into an autosave body: `base`
    // (built from the hydrated chatbot) no longer carries `accounts` at all.
    it("never reintroduces a hydrated chatbot's existing linked accounts into an autosave body", async () => {
      chatbot.mockReturnValue({
        chatbot: bot({
          accounts: [{ id: "a1", type: "FACEBOOK_ACCOUNT", name: "Existing" }],
        }),
      });
      render(tree());
      await renameTo("Lotus Spa");
      await waitFor(() => expect(update).toHaveBeenCalled());
      expect(update.mock.calls.at(-1)?.[0]?.body?.accounts).toEqual([]);
    });

    it("keeps the builder open and shows an error when activating fails", async () => {
      activate.mockRejectedValue(new Error("down"));
      chatbot.mockReturnValue({ chatbot: bot() });
      render(tree());
      await userEvent.click(
        await screen.findByRole("button", { name: "agentBuilder.ui.finish" }),
      );
      await waitFor(() =>
        expect(toastError).toHaveBeenCalledWith("chatbot.edit.error"),
      );
      expect(screen.queryByText("agentBuilder.ui.finished")).toBeNull();
      expect(
        screen.getByRole("button", { name: "agentBuilder.ui.finish" }),
      ).toBeDefined();
    });

    it("flushes the pending autosave on unmount", async () => {
      chatbot.mockReturnValue({ chatbot: bot() });
      const { unmount } = render(tree());
      await renameTo("Lotus Spa");
      unmount();
      expect(update).toHaveBeenCalledOnce();
      expect(update.mock.calls[0][0]).toMatchObject({
        id: "bot-9",
        body: {
          agentProfile: expect.objectContaining({ businessName: "Lotus Spa" }),
        },
      });
    });

    // Fix round 3: account membership never travels through the autosave
    // payload at all any more, so this is now trivially true (no "keep the
    // linked set in sync" logic left to verify); the assertion that
    // matters is simply that `accounts` is always empty, never the stale
    // (or even the correct) linked set.
    it("sends accounts: [] in the next autosave even after a channel is linked through the channels turn", async () => {
      chatbot.mockReturnValue({
        chatbot: bot({
          accounts: [{ id: "a1", type: "FACEBOOK_ACCOUNT", name: "Existing" }],
        }),
      });
      linkAccount.mockResolvedValue({
        data: { data: { id: "a2", type: "TELEGRAM_BOT", name: "New Bot" } },
      });
      linkChatbotAccount.mockResolvedValue({
        data: { data: { linked: ["a2"], skipped: [] } },
      });
      render(tree());

      // Reopen the (already-hydrated) channels turn and link a Telegram bot.
      await userEvent.click(
        await screen.findByText(/agentBuilder\.questions\.channels\.lead/),
      );
      await userEvent.click(screen.getByText("agentBuilder.channels.telegram"));
      const token = `123456:${"A".repeat(40)}`;
      await userEvent.type(
        screen.getByLabelText("agentBuilder.ui.telegramTokenLabel"),
        token,
      );
      await userEvent.click(
        screen.getByRole("button", {
          name: "accounts.create.connect.telegram.cta",
        }),
      );
      await waitFor(() =>
        expect(linkChatbotAccount).toHaveBeenCalledWith({ accounts: ["a2"] }),
      );

      // An unrelated answer edit triggers the next autosave.
      await renameTo("Lotus Spa");
      await waitFor(() => expect(update).toHaveBeenCalled());
      const lastBody = update.mock.calls.at(-1)?.[0]?.body;
      expect(lastBody.accounts).toEqual([]);
    });

    // Fix round 3, item 3: a debounced answer queued just before (or during)
    // a link starts must still flush normally if the builder unmounts: there's
    // no serialization left to interfere (round 2's accountsBusy gating was
    // removed once `accounts` stopped traveling through this payload at
    // all), and the flushed body's accounts is always [].
    it("flushes a debounced answer with accounts: [] if the builder unmounts while a link is still in flight", async () => {
      chatbot.mockReturnValue({
        chatbot: bot({
          accounts: [{ id: "a1", type: "FACEBOOK_ACCOUNT", name: "Existing" }],
        }),
      });
      linkAccount.mockResolvedValue({
        data: { data: { id: "a2", type: "TELEGRAM_BOT", name: "New Bot" } },
      });
      // Never resolves: the link is still in flight when the builder unmounts.
      linkChatbotAccount.mockReturnValue(new Promise(() => {}));
      const { unmount } = render(tree());

      // Queue an unrelated debounced answer edit first.
      await renameTo("Lotus Spa");

      // Before that debounce fires, start a link (still pending at unmount).
      await userEvent.click(
        await screen.findByText(/agentBuilder\.questions\.channels\.lead/),
      );
      await userEvent.click(screen.getByText("agentBuilder.channels.telegram"));
      const token = `123456:${"A".repeat(40)}`;
      await userEvent.type(
        screen.getByLabelText("agentBuilder.ui.telegramTokenLabel"),
        token,
      );
      await userEvent.click(
        screen.getByRole("button", {
          name: "accounts.create.connect.telegram.cta",
        }),
      );
      await waitFor(() => expect(linkChatbotAccount).toHaveBeenCalled());

      unmount();

      expect(update).toHaveBeenCalled();
      const lastCall = update.mock.calls.at(-1)?.[0];
      expect(lastCall).toMatchObject({
        id: "bot-9",
        body: {
          agentProfile: expect.objectContaining({ businessName: "Lotus Spa" }),
        },
      });
      expect(lastCall.body.accounts).toEqual([]);
    });
  });

  it("starts fresh when the chatbot has no builder profile, so the draft never takes its accounts", async () => {
    chatbot.mockReturnValue({
      chatbot: {
        id: "legacy-1",
        name: "Legacy bot",
        status: "active",
        accounts: [{ id: "acc-1" }],
        welcomeMessage: "Hi",
      },
    });
    render(
      <MemoryRouter initialEntries={["/ws/chatbot/create?chatbotId=legacy-1"]}>
        <AgentBuilder />
      </MemoryRouter>,
    );
    await pickBeautyTemplate();
    await answerToAgentName();
    await waitFor(() => expect(create).toHaveBeenCalledOnce());
    expect(create.mock.calls[0][0]).toMatchObject({ accounts: [] });
  });

  describe("arriving from a channel page", () => {
    const renderFromChannel = () =>
      render(
        <MemoryRouter initialEntries={["/ws/chatbot/create?accountId=acc-1"]}>
          <AgentBuilder />
        </MemoryRouter>,
      );

    beforeEach(() => {
      prefillAccount.mockReturnValue({
        account: {
          id: "acc-1",
          type: "FACEBOOK_PAGE",
          name: "Axios English Center",
        },
        isError: false,
      });
    });

    it("prefills the business name and connects the channel to the draft", async () => {
      linkChatbotAccount.mockResolvedValue({
        data: { data: { linked: ["acc-1"], skipped: [] } },
      });
      renderFromChannel();

      await pickBeautyTemplate();
      expect(
        screen.getByRole("textbox", {
          name: "agentBuilder.questions.businessName.title",
        }),
      ).toHaveValue("Axios English Center");

      await answerCurrent(); // businessName (keeps the prefilled value)
      await answerCurrent(); // agentName, creates the draft
      await waitFor(() =>
        expect(linkChatbotAccount).toHaveBeenCalledWith({
          accounts: ["acc-1"],
        }),
      );
      await answerUntilChannels();
      await screen.findByText("agentBuilder.ui.connected");
      expect(
        screen.getByRole("button", { name: "agentBuilder.ui.unlinkChannel" }),
      ).toBeInTheDocument();
    });

    it("tells the owner when the channel already belongs to another agent", async () => {
      linkChatbotAccount.mockResolvedValue({
        data: {
          data: {
            linked: [],
            skipped: [{ id: "acc-1", name: "Axios English Center" }],
          },
        },
      });
      renderFromChannel();
      await pickBeautyTemplate();
      await answerCurrent();
      await answerCurrent();

      await waitFor(() =>
        expect(toastError).toHaveBeenCalledWith("agentBuilder.ui.channelInUse"),
      );
      expect(
        screen.queryByText("agentBuilder.ui.connected"),
      ).not.toBeInTheDocument();
    });

    it("keeps going when the connect request fails", async () => {
      linkChatbotAccount.mockRejectedValue(new Error("down"));
      renderFromChannel();
      await pickBeautyTemplate();
      await answerCurrent();
      await answerCurrent();

      await waitFor(() =>
        expect(toastError).toHaveBeenCalledWith(
          "agentBuilder.ui.connectFailed",
        ),
      );
    });

    it("starts without prefill when the channel cannot be loaded", async () => {
      prefillAccount.mockReturnValue({ account: undefined, isError: true });
      renderFromChannel();

      await waitFor(() =>
        expect(toastError).toHaveBeenCalledWith(
          "agentBuilder.ui.channelLoadFailed",
        ),
      );
      await pickBeautyTemplate();
      expect(
        screen.getByRole("textbox", {
          name: "agentBuilder.questions.businessName.title",
        }),
      ).toHaveValue("");
      await answerCurrent();
      await answerCurrent();
      expect(linkChatbotAccount).not.toHaveBeenCalled();
    });

    it("ignores a channel type the builder never connects", async () => {
      prefillAccount.mockReturnValue({
        account: {
          id: "acc-1",
          type: "FACEBOOK_ACCOUNT",
          name: "Owner Account",
        },
        isError: false,
      });
      renderFromChannel();
      await pickBeautyTemplate();
      expect(
        screen.getByRole("textbox", {
          name: "agentBuilder.questions.businessName.title",
        }),
      ).toHaveValue("");
      await answerCurrent();
      await answerCurrent();
      await waitFor(() => expect(create).toHaveBeenCalledOnce());
      expect(linkChatbotAccount).not.toHaveBeenCalled();
    });
  });

  describe("the test panel", () => {
    const desktopPanel = () =>
      screen.getByTestId("test-panel").closest("[aria-hidden], [inert]") ??
      screen.getByTestId("test-panel").parentElement!.parentElement!;

    it("shows neither the panel nor the Try agent button before the draft exists", () => {
      mockMatchMedia(true);
      renderBuilder();
      expect(
        screen.queryByRole("button", { name: "agentBuilder.ui.tryAgent" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByTestId("test-panel")).not.toBeInTheDocument();
    });

    // Panel visibility and the auto-open-once effect now key off the same
    // signal (chatbotId), so by the time the header button exists, the
    // panel has already auto-opened: there is no longer an observable
    // "unlocked but still collapsed, draft still creating" state (that
    // required chatbotId, which is exactly what unlocks the button/panel).

    it("the header toggle opens and closes it on desktop (already auto-opened once the draft exists)", async () => {
      mockMatchMedia(true);
      renderBuilder();
      await pickBeautyTemplate();
      await answerToAgentName();
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "agentBuilder.ui.tryAgent" }),
        ).toBeInTheDocument(),
      );
      await waitFor(() =>
        expect(desktopPanel()).not.toHaveAttribute("aria-hidden"),
      );

      await userEvent.click(
        screen.getByRole("button", { name: "agentBuilder.ui.tryAgent" }),
      );
      expect(desktopPanel()).toHaveAttribute("aria-hidden", "true");

      await userEvent.click(
        screen.getByRole("button", { name: "agentBuilder.ui.tryAgent" }),
      );
      expect(desktopPanel()).not.toHaveAttribute("aria-hidden");
    });

    it("opens automatically once the draft chatbot is created, and stays closed once the user closes it", async () => {
      mockMatchMedia(true);
      renderBuilder();
      await pickBeautyTemplate();
      await answerToAgentName();
      await waitFor(() => expect(create).toHaveBeenCalledOnce());
      await waitFor(() =>
        expect(desktopPanel()).not.toHaveAttribute("aria-hidden"),
      );

      // Closing it by hand is respected: it does not reopen itself again.
      await userEvent.click(
        screen.getByRole("button", { name: "agentBuilder.ui.tryAgent" }),
      );
      expect(desktopPanel()).toHaveAttribute("aria-hidden", "true");

      // ...even once a later answer triggers another save.
      await userEvent.click(screen.getByText(/businessName\.lead Lotus/));
      const input = screen.getByRole("textbox", {
        name: "agentBuilder.questions.businessName.title",
      });
      await userEvent.type(input, " Spa");
      await userEvent.click(
        screen.getByRole("button", { name: "actions.next" }),
      );
      await waitFor(() => expect(update).toHaveBeenCalled());
      expect(desktopPanel()).toHaveAttribute("aria-hidden", "true");
    });

    it("is a full-screen sheet on mobile, opened by the floating button and closed by its own close control", async () => {
      mockMatchMedia(false);
      renderBuilder();
      await pickBeautyTemplate();
      await answerToAgentName();
      await waitFor(() =>
        expect(screen.getByTestId("test-panel")).toBeInTheDocument(),
      );

      const sheet = screen.getByTestId("test-panel").closest("aside")!;
      expect(sheet).toHaveAttribute("aria-hidden", "true");

      // Both the header toggle and the floating "Try agent" button share the
      // same label on mobile; the floating one is the last in the DOM.
      const tryAgentButtons = screen.getAllByRole("button", {
        name: "agentBuilder.ui.tryAgent",
      });
      await userEvent.click(tryAgentButtons[tryAgentButtons.length - 1]!);
      expect(sheet).not.toHaveAttribute("aria-hidden");

      await userEvent.click(
        screen.getByRole("button", { name: "actions.close" }),
      );
      expect(sheet).toHaveAttribute("aria-hidden", "true");
    });

    it("does not remount TestPanel (and its chat session) when the viewport crosses the md breakpoint", async () => {
      const viewport = mockMatchMediaToggleable(true); // start desktop
      renderBuilder();
      await pickBeautyTemplate();
      await answerToAgentName();
      await waitFor(() =>
        expect(screen.getByTestId("test-panel")).toBeInTheDocument(),
      );
      expect(testPanelMounts).toHaveBeenCalledOnce();

      // Cross from desktop to mobile, and back.
      act(() => viewport.flip());
      await waitFor(() =>
        expect(screen.getByTestId("test-panel")).toBeInTheDocument(),
      );
      expect(testPanelMounts).toHaveBeenCalledOnce();

      act(() => viewport.flip());
      await waitFor(() =>
        expect(screen.getByTestId("test-panel")).toBeInTheDocument(),
      );
      expect(testPanelMounts).toHaveBeenCalledOnce();
    });
    it("keeps the desktop panel visible with reduced motion (the opacity crossfade is mobile-only)", async () => {
      mockMatchMedia(true);
      renderBuilder();
      await pickBeautyTemplate();
      await answerToAgentName();
      await waitFor(() =>
        expect(desktopPanel()).not.toHaveAttribute("aria-hidden"),
      );
      expect(screen.getByTestId("test-panel").closest("aside")).toHaveClass(
        "md:motion-reduce:opacity-100",
      );
    });

    it("reflects the panel state in aria-expanded on the header toggle (desktop)", async () => {
      mockMatchMedia(true);
      renderBuilder();
      await pickBeautyTemplate();
      await answerToAgentName();
      const toggle = await screen.findByRole("button", {
        name: "agentBuilder.ui.tryAgent",
      });
      await waitFor(() =>
        expect(toggle).toHaveAttribute("aria-expanded", "true"),
      );
      await userEvent.click(toggle);
      expect(toggle).toHaveAttribute("aria-expanded", "false");
    });

    it("is a labelled modal dialog on mobile: focus moves in on open, Escape closes it and focus returns to the opener", async () => {
      mockMatchMedia(false);
      renderBuilder();
      await pickBeautyTemplate();
      await answerToAgentName();
      await waitFor(() =>
        expect(screen.getByTestId("test-panel")).toBeInTheDocument(),
      );

      const sheet = screen.getByTestId("test-panel").closest("aside")!;
      const [headerToggle, floating] = screen.getAllByRole("button", {
        name: "agentBuilder.ui.tryAgent",
      });
      expect(headerToggle).toHaveAttribute("aria-expanded", "false");
      expect(floating).toHaveAttribute("aria-expanded", "false");

      await userEvent.click(floating!);
      expect(sheet).toHaveAttribute("role", "dialog");
      expect(sheet).toHaveAttribute("aria-modal", "true");
      expect(sheet).toHaveAttribute("aria-label", "agentBuilder.ui.tryAgent");
      expect(sheet.contains(document.activeElement)).toBe(true);
      expect(floating).toHaveAttribute("aria-expanded", "true");
      expect(headerToggle).toHaveAttribute("aria-expanded", "true");
      // The route modal must not also close on this Escape.
      expect(setCloseOnEscape).toHaveBeenLastCalledWith(false);

      await userEvent.keyboard("{Escape}");
      expect(sheet).toHaveAttribute("aria-hidden", "true");
      expect(document.activeElement).toBe(floating);
      expect(setCloseOnEscape).toHaveBeenLastCalledWith(true);
    });

    it("returns focus to the opener when the mobile sheet's close control closes it", async () => {
      mockMatchMedia(false);
      renderBuilder();
      await pickBeautyTemplate();
      await answerToAgentName();
      await waitFor(() =>
        expect(screen.getByTestId("test-panel")).toBeInTheDocument(),
      );

      const floating = screen
        .getAllByRole("button", { name: "agentBuilder.ui.tryAgent" })
        .at(-1)!;
      await userEvent.click(floating);
      await userEvent.click(
        screen.getByRole("button", { name: "actions.close" }),
      );
      expect(document.activeElement).toBe(floating);
    });
  });

  it("makes the step-0 bubble read-only once the agent is activated", async () => {
    renderBuilder();
    await pickBeautyTemplate();
    for (
      let i = 0;
      i < 60 &&
      !screen.queryByRole("button", { name: "agentBuilder.ui.finish" });
      i++
    ) {
      await answerCurrent();
    }
    expect(
      screen.getByRole("button", { name: "agentBuilder.ui.templateAnswer" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "agentBuilder.ui.finish" }),
      ).toBeEnabled(),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "agentBuilder.ui.finish" }),
    );
    await screen.findByText("agentBuilder.ui.finished");

    expect(
      screen.getByText("agentBuilder.ui.templateAnswer"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "agentBuilder.ui.templateAnswer" }),
    ).not.toBeInTheDocument();
  }, 20000);
});
