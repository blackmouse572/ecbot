import {
  createProfile,
  describeStart,
  learnStart,
  migrateProfile,
  type LearnDraft,
  type AgentProfile,
  type BusinessTypeId,
} from "@repo/agent-blueprint";
import type {
  AgentLearnRunResponseDto,
  ChatbotCreateRequestDto,
  ChatbotGetDetailResponseDto,
  ChatbotLinkAccountResponseDto,
} from "@repo/client";
import {
  useCreateChatbot,
  useLinkChatbotAccount,
  useLinkLearnRunChatbot,
  useToggleChatbotActivate,
  useUpdateChatbot,
} from "@/hooks/api";
import { analytics } from "@/analytics";
import { useAgentBuilderSuggest } from "@/hooks/api/agent-builder";
import { useOrderSettings } from "@/hooks/api/orders";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useUISound } from "@/modules/sound";
import { toast } from "@medusajs/ui";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  builderReducer,
  initialBuilderState,
  isDraftReady,
  hydratedAnswers,
  savedProfile,
  type LinkedAccountRef,
} from "./builder-state";
import { toChatbotPayload } from "./to-chatbot-payload";

const SAVE_DEBOUNCE_MS = 600;

/** One channel a learn run read (`sources` in the run response). */
type LearnRunSource = {
  accountId: string;
  name: string;
  platform: string;
  failed?: boolean;
};

/**
 * The chatbot's editable fields only. Read-only ones (timestamps, ids, the
 * compiled prompt) change on every refetch and would make each one look like
 * an unsaved edit. `accounts` is excluded too (fix round 3): it never
 * travels through this payload, only the guarded link/unlink endpoints
 * change it, so a reopened bot's existing linked accounts can never
 * reintroduce themselves into an autosave body. toChatbotPayload also
 * forces `accounts: []` unconditionally, as a second, independent guard.
 */
const READ_ONLY_FIELDS = new Set<string>([
  "id",
  "createdAt",
  "createdBy",
  "updatedAt",
  "updatedBy",
  "deleted",
  "deletedAt",
  "deletedBy",
  "generalKnowledge",
  "workspace",
  "status",
  "modelProvider",
  "accounts",
]);

function baseFrom(
  chatbot: ChatbotGetDetailResponseDto,
): Partial<ChatbotCreateRequestDto> {
  const editable = Object.fromEntries(
    Object.entries(chatbot).filter(([key]) => !READ_ONLY_FIELDS.has(key)),
  );
  return editable as Partial<ChatbotCreateRequestDto>;
}

export function useAgentBuilder({
  hydrateFrom: source,
  ensurePrefillChannel,
  businessName,
}: {
  hydrateFrom?: ChatbotGetDetailResponseDto;
  ensurePrefillChannel?: () => Promise<LinkedAccountRef | undefined>;
  /** The shop name typed on the welcome screen, filled in on either start. */
  businessName?: string;
}) {
  // A chatbot made without the builder has no profile to resume: start fresh
  // instead, so the new draft never takes over its accounts or settings.
  const hydrateFrom = source?.agentProfile ? source : undefined;
  const { t, i18n } = useTranslation();
  const language = i18n.language?.startsWith("vi") ? "vi" : "en";
  const [state, dispatch] = useReducer(builderReducer, initialBuilderState);
  const { workspaceSlug } = useWorkspaceParams();
  const { enabled: ordersEnabled } = useOrderSettings(workspaceSlug);
  useEffect(() => {
    dispatch({ type: "ordersEnabled", enabled: ordersEnabled });
  }, [ordersEnabled]);
  const suggest = useAgentBuilderSuggest();
  const create = useCreateChatbot();
  const update = useUpdateChatbot();
  const activate = useToggleChatbotActivate();
  const playSound = useUISound();
  const [starting, setStarting] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const creating = useRef(false);
  const lastSaved = useRef("");
  // The last snapshot a save failed on: it is retried only once the profile
  // changes, never in a loop on re-render.
  const failed = useRef("");
  // The debounced save not sent yet, flushed on unmount.
  const pending = useRef<{
    id: string;
    body: ChatbotCreateRequestDto;
    snapshot: string;
  } | null>(null);
  // The save in flight. Saves run one at a time, in order, so an older answer
  // can never land after a newer one.
  const inFlight = useRef<Promise<void> | null>(null);
  // Hydrate a given chatbot id only once: `hydrateFrom` is refetched (a new
  // object reference with the same id) after every autosave, and re-running
  // "hydrate" on each refetch would replace in-progress local answers with
  // the last-saved server snapshot.
  const hydratedId = useRef<string | null>(null);

  const extraInstructions = hydrateFrom?.extraInstructions ?? "";
  // `state.linkedAccounts` (builder-state.ts) is for the UI and the channels
  // answer only; it never feeds into `base`/the autosave payload (fix
  // round 3: account membership changes only through the guarded
  // link/unlink endpoints, never through this create/update body).
  const base = useMemo(
    () => (hydrateFrom ? baseFrom(hydrateFrom) : {}),
    [hydrateFrom],
  );

  useEffect(() => {
    if (!hydrateFrom?.agentProfile) return;
    if (hydratedId.current === hydrateFrom.id) return;
    hydratedId.current = hydrateFrom.id;
    // An answer to a question the builder no longer asks shows in the one
    // that replaced it (#155).
    const profile = migrateProfile(
      hydrateFrom.agentProfile as unknown as AgentProfile,
    );
    const accounts = (hydrateFrom.accounts ?? []).map((a) => ({
      id: a.id,
      type: a.type,
      name: a.name,
    }));
    // Same shape autosave sends, so opening an agent saves nothing.
    const answered = hydratedAnswers(profile, { ordersEnabled });
    lastSaved.current = JSON.stringify(
      toChatbotPayload({ ...profile, answered }, extraInstructions, base),
    );
    dispatch({
      type: "hydrate",
      profile,
      chatbotId: hydrateFrom.id,
      finished: hydrateFrom.status === "active",
      accounts,
    });
    // ordersEnabled only shapes the first snapshot, never re-hydrates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrateFrom, extraInstructions, base]);

  // What to link once the draft exists, set per start: the quick-create
  // channel (once per session) or the channels a learn run read. A restart
  // replaces it, so an abandoned start never links to the next one's draft.
  const prefillLinked = useRef(false);
  const pendingLink = useRef<LinkedAccountRef[] | "prefill" | null>(null);
  // The learn run a start came from: its draft agent is saved on the run,
  // so opening the run again (bell, agent list) opens this agent.
  const learnRunId = useRef<string | null>(null);
  const queuePrefillLink = () => {
    learnRunId.current = null;
    pendingLink.current =
      ensurePrefillChannel && !prefillLinked.current ? "prefill" : null;
  };

  const startFromDescription = async (description: string) => {
    queuePrefillLink();
    setStarting(true);
    const [suggestion, channel] = await Promise.all([
      suggest.mutateAsync(description).catch(() => null),
      ensurePrefillChannel?.() ?? Promise.resolve(undefined),
    ]);
    setStarting(false);
    // What the description already answered is shown, not asked (#256).
    const { profile, answered, understood } = describeStart(
      suggestion,
      description,
      language,
    );
    dispatch({
      type: "start",
      profile,
      suggestion: understood ? suggestion : null,
      understood,
      answered,
      source: "describe",
      description,
      prefillBusinessName: channel?.name ?? businessName,
    });
  };

  // A quick-create channel's name wins over the welcome screen's.
  const startFromTemplate = async (type: BusinessTypeId) => {
    queuePrefillLink();
    const channel = await ensurePrefillChannel?.();
    dispatch({
      type: "start",
      profile: createProfile(type, language),
      suggestion: null,
      source: "template",
      prefillBusinessName: channel?.name ?? businessName,
    });
  };

  // The channels a finished learn run read get this agent once its draft
  // exists, like a quick create's channel (Q4: no channels question).
  const startFromLearnRun = (run: AgentLearnRunResponseDto) => {
    const learned = learnStart(
      run.draft as LearnDraft | null | undefined,
      language,
    );
    const { understood, sources } = learned;
    // The name typed on the picker (L1) creates the draft right away.
    const agentName = run.agentName?.trim();
    const profile = agentName
      ? { ...learned.profile, agentName }
      : learned.profile;
    const answered = agentName
      ? [...learned.answered, "agentName"]
      : learned.answered;
    const channels = ((run.sources ?? []) as LearnRunSource[])
      .filter((s) => !s.failed)
      .map((s) => ({
        id: s.accountId,
        name: s.name,
        type: s.platform as LinkedAccountRef["type"],
      }));
    pendingLink.current = channels.length ? channels : null;
    analytics.captureOnce(
      `agent_learn_draft_opened:${run.id}`,
      "agent_learn_draft_opened",
      {
        facts: Object.keys((run.draft as LearnDraft | null)?.facts ?? {})
          .length,
        channel_count: channels.length,
      },
    );
    learnRunId.current = run.id;
    dispatch({
      type: "start",
      profile,
      suggestion: null,
      understood,
      answered,
      source: "learn",
      learnSources: sources,
      description: channels.map((c) => c.name).join(", "),
      prefillBusinessName: channels[0]?.name ?? businessName,
    });
  };

  const saved = useMemo(
    () => savedProfile(state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.profile, state.answered],
  );

  // Create the inactive draft as soon as the business type is answered
  // (wireframe delta section 4). A failure is retried once an answer
  // changes the profile.
  const createDraft = create.mutateAsync;
  useEffect(() => {
    if (!saved || state.chatbotId || creating.current || !isDraftReady(state))
      return;
    const body = toChatbotPayload(saved, extraInstructions, base);
    const snapshot = JSON.stringify(body);
    if (snapshot === failed.current) return;
    creating.current = true;
    createDraft({ ...body, status: "inactive" } as ChatbotCreateRequestDto)
      .then((res) => {
        const id = (res as { data?: { data?: { id?: string } } }).data?.data
          ?.id;
        if (!id) throw new Error("missing chatbot id");
        lastSaved.current = snapshot;
        setSaveError(false);
        dispatch({ type: "draftCreated", chatbotId: id });
      })
      .catch(() => {
        failed.current = snapshot;
        setSaveError(true);
      })
      .finally(() => {
        creating.current = false;
      });
  }, [state, saved, extraInstructions, base, createDraft]);

  // The channel a quick create arrived with is connected to the draft as
  // soon as it exists, so the channels question shows it already connected.
  // A restart keeps the same draft, so a later learn run links here too.
  const linkPrefill = useLinkChatbotAccount(state.chatbotId ?? "");

  useEffect(() => {
    const pending = pendingLink.current;
    if (!state.chatbotId || !pending) return;
    pendingLink.current = null;
    void (async () => {
      let channels: LinkedAccountRef[];
      if (pending === "prefill") {
        prefillLinked.current = true;
        const channel = await ensurePrefillChannel?.();
        channels = channel ? [channel] : [];
      } else {
        channels = pending;
      }
      if (!channels.length) return;
      try {
        const res = await linkPrefill.mutateAsync({
          accounts: channels.map((c) => c.id),
        });
        const result = (res.data as A)?.data as
          ChatbotLinkAccountResponseDto | undefined;
        const linked = channels.filter((c) => result?.linked?.includes(c.id));
        if (linked.length)
          dispatch({ type: "accountsLinked", accounts: linked });
        // A channel a learn run read keeps the agent it already has: the
        // picker said so, so only the quick-create channel warns here.
        if (pending === "prefill")
          for (const c of channels)
            if (!linked.includes(c))
              toast.error(t("agentBuilder.ui.channelInUse", { name: c.name }));
      } catch {
        toast.error(t("agentBuilder.ui.connectFailed"));
      }
    })();
    // The profile changes on every start: a restart's new pending link runs
    // against the draft that already exists.
  }, [state.chatbotId, state.profile, ensurePrefillChannel, linkPrefill, t]);

  const linkLearnRun = useLinkLearnRunChatbot();
  const linkRun = linkLearnRun.mutate;
  useEffect(() => {
    const runId = learnRunId.current;
    if (!state.chatbotId || !runId) return;
    learnRunId.current = null;
    linkRun({ id: runId, chatbotId: state.chatbotId });
  }, [state.chatbotId, state.profile, linkRun]);

  // After the draft exists, every answer saves the full payload (debounced).
  // No longer serialized against account link/unlink (fix round 3): since
  // `accounts` is always `[]` in this payload, autosave and a link/unlink
  // can never race on it: they're independent mutations now, by
  // construction rather than by timing.
  const save = update.mutateAsync;
  const enqueueSave = useCallback(
    (id: string, body: ChatbotCreateRequestDto, snapshot: string) => {
      const run = () =>
        save({ id, body }).then(
          () => {
            lastSaved.current = snapshot;
            setSaveError(false);
          },
          () => {
            failed.current = snapshot;
            setSaveError(true);
          },
        );
      // Start right away when idle, so an unmount flush is sent synchronously.
      const next: Promise<void> = (
        inFlight.current ? inFlight.current.then(run) : run()
      ).finally(() => {
        if (inFlight.current === next) inFlight.current = null;
      });
      inFlight.current = next;
    },
    [save],
  );
  useEffect(() => {
    pending.current = null;
    if (!state.chatbotId || !saved) return;
    const body = toChatbotPayload(saved, extraInstructions, base);
    const snapshot = JSON.stringify(body);
    if (snapshot === lastSaved.current || snapshot === failed.current) return;
    const id = state.chatbotId;
    pending.current = { id, body, snapshot };
    const timer = setTimeout(() => {
      pending.current = null;
      enqueueSave(id, body, snapshot);
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [state.chatbotId, saved, extraInstructions, base, enqueueSave]);

  // Leaving the builder sends the answer still waiting on the debounce.
  useEffect(
    () => () => {
      const last = pending.current;
      if (last && last.snapshot !== lastSaved.current)
        enqueueSave(last.id, last.body, last.snapshot);
    },
    [enqueueSave],
  );

  const finish = async () => {
    if (!state.chatbotId) return;
    try {
      await activate.mutateAsync({ id: state.chatbotId, active: true });
      playSound("toggle-on");
      dispatch({ type: "finished" });
    } catch {
      toast.error(t("chatbot.edit.error"));
    }
  };

  return {
    state,
    dispatch,
    startFromDescription,
    startFromTemplate,
    startFromLearnRun,
    starting,
    saveError,
    finish,
    finishing: activate.isPending,
    extraInstructions,
  };
}

export type AgentBuilderController = ReturnType<typeof useAgentBuilder>;
