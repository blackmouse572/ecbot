import { NoteTextarea } from "@/components/common/note-textarea";
import {
  TELEGRAM_TOKEN_PATTERN,
  TelegramTokenField,
} from "@/components/channel-connect/telegram-token-field";
import {
  isHttpUrl,
  splitOrigins,
} from "@/components/channel-connect/website-origins";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import {
  useChannelQuota,
  useConfirmAccountLink,
  useLinkAccount,
  usePreviewAccountLink,
  useLinkChatbotAccount,
  useProvisionWebsiteWidget,
  useUnlinkAccounts,
  useUnlinkChatbotAccount,
} from "@/hooks/api";
import type { AccountLinkPreviewResponseDto } from "@/hooks/api";
import { useOAuthLogin } from "@/hooks/use-oauth-login";
import { PickChannelsStep } from "@/routes/accounts/account-create/components/account-create-form/pick-channels-step";
import { useUISound } from "@/modules/sound";
import { LINK_SELECTION_EXPIRED_STATUS_CODE } from "@/routes/accounts/account-create/components/account-create-form/constants";
import type { Issued } from "@/components/account-connect/issued";
import { IssuedPanel } from "@/components/account-connect/issued-panel";
import { XMarkMini } from "@medusajs/icons";
import { ChannelLimitAlert } from "@/components/channel-connect/channel-limit-alert";
import { Button, IconButton, Input, Label, Text, clx } from "@medusajs/ui";
import type { ChannelId } from "@repo/agent-blueprint";
import type {
  AccountGetDetailResponseDto,
  AccountListResponseDto,
  ChatbotLinkAccountResponseDto,
} from "@repo/client";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { LinkedAccountRef } from "../builder-state";
import {
  CHANNEL_CONNECT,
  channelOfAccountType,
  isConnectableAccountType,
  type OAuthPlatform,
} from "../channel-accounts";
import { channelIcon } from "./channel-icon";

const GRID_CHANNELS: ChannelId[] = [
  "messenger",
  "zalo",
  "telegram",
  "website",
  "instagram",
  "tiktok",
  "shopee",
  "wechat",
];
const COMING_SOON_CHANNELS = GRID_CHANNELS.filter(
  (c) => CHANNEL_CONNECT[c].kind === "comingSoon",
);

// A linked account's platform-typed response, as `useLinkAccount` actually
// resolves it (see hooks/api/accounts.ts: `res.data.data`). Facebook returns
// the primary account plus any pages under `pages`; the generated response
// type only carries `message`/`statusCode`, so this mirrors the accounts
// create form's own cast rather than inventing a stricter type the client
// doesn't generate.
type LinkedAccount = AccountGetDetailResponseDto & {
  pages?: AccountGetDetailResponseDto[];
};

type Props = {
  chatbotId: string;
  agentName: string;
  channels: string[];
  linkedAccounts: LinkedAccountRef[];
  onAccountsLinked: (accounts: LinkedAccountRef[]) => void;
  onAccountsUnlinked: (ids: string[]) => void;
  onAnswer: (channels: string[]) => void;
};

export function ChannelConnect({
  chatbotId,
  agentName,
  channels,
  linkedAccounts,
  onAccountsLinked,
  onAccountsUnlinked,
  onAnswer,
}: Props) {
  const { t } = useTranslation();
  const { accounts: unlinkedAccounts } = useUnlinkAccounts();

  const linkAccount = useLinkAccount();
  const previewLink = usePreviewAccountLink();
  const confirmLink = useConfirmAccountLink();
  // A Facebook sign-in waiting for the user to tick its Pages.
  const [pagePick, setPagePick] =
    useState<AccountLinkPreviewResponseDto | null>(null);
  const channelQuota = useChannelQuota();
  const linkChatbotAccount = useLinkChatbotAccount(chatbotId);
  const unlinkChatbotAccount = useUnlinkChatbotAccount(chatbotId);
  const provisionWidget = useProvisionWebsiteWidget();

  const [busy, setBusy] = useState<string | null>(null);
  // Fix round 2, item 5: a single busy value already means only one change
  // is in flight; every other account action is disabled while it's set, so
  // changes can never overlap.
  // An open Page picker holds the rest too, so Next can't skip past it.
  const accountsLocked = busy !== null || pagePick !== null;
  const [error, setError] = useState(false);
  // Accounts the server refused to link because they already belong to
  // another chatbot (fix round 2, item 1: enforced server-side now, not
  // pre-checked against a client-side list that only ever saw one page).
  const [inUseAccounts, setInUseAccounts] = useState<
    { id: string; name: string }[]
  >([]);
  const [expanded, setExpanded] = useState<ChannelId | null>(null);
  const [telegramToken, setTelegramToken] = useState("");
  const [telegramError, setTelegramError] = useState<string | undefined>();
  const [widgetName, setWidgetName] = useState(agentName);
  const [widgetOrigins, setWidgetOrigins] = useState("");
  const [widgetError, setWidgetError] = useState<string | undefined>();
  const [issued, setIssued] = useState<Issued | null>(null);
  const [comingSoon, setComingSoon] = useState<Set<ChannelId>>(
    () =>
      new Set(
        channels.filter((c) =>
          COMING_SOON_CHANNELS.includes(c as ChannelId),
        ) as ChannelId[],
      ),
  );
  const widgetNameId = useId();
  const widgetOriginsId = useId();

  // Which oauth popup is currently in flight; every oauth hook below stays
  // mounted at once (their cards are always visible), so this stops another
  // platform's listener from also reacting to a single postMessage.
  const pendingOAuth = useRef<ChannelId | null>(null);
  const playSound = useUISound();

  /**
   * Runs one account mutation, managing the busy/error UI state around it.
   * (Round 1 item 5 also serialized this against autosave; that's no longer
   * needed since round 3 removed `accounts` from the autosave payload
   * entirely, so the two can never race.)
   */
  const runAccountChange = async (busyKey: string, fn: () => Promise<void>) => {
    setBusy(busyKey);
    setError(false);
    try {
      await fn();
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };

  /**
   * Applies the server's link result (round 2, item 1: the ownership check
   * happens in ChatbotService.linkBatchAccounts, not a client-side
   * pre-check). Fails closed (round 3, item 4): only ids the response
   * explicitly reports under `linked` become chips; an id in neither list,
   * or an undefined result entirely, links nothing. If nothing was linked
   * and nothing was reported skipped either, that's an unexpected response
   * shape, surfaced the same as any other connect failure.
   */
  const applyLinkResult = (
    candidates: LinkedAccountRef[],
    result: ChatbotLinkAccountResponseDto | undefined,
  ) => {
    const linkedIds = new Set(result?.linked ?? []);
    const skipped = result?.skipped ?? [];
    const linked = candidates.filter((c) => linkedIds.has(c.id));
    if (skipped.length) {
      setInUseAccounts((prev) => {
        const existing = new Set(prev.map((a) => a.id));
        return [...prev, ...skipped.filter((s) => !existing.has(s.id))];
      });
    }
    if (linked.length) {
      playSound("connect");
      onAccountsLinked(linked);
    }
    if (!linked.length && !skipped.length) setError(true);
  };

  const linkCandidates = async (candidates: LinkedAccountRef[]) => {
    if (!candidates.length) return;
    const res = await linkChatbotAccount.mutateAsync({
      accounts: candidates.map((c) => c.id),
    });
    applyLinkResult(
      candidates,
      (res.data as A)?.data as ChatbotLinkAccountResponseDto | undefined,
    );
  };

  // Links a connect result's channels to this agent. Facebook: the Pages
  // only, never the user-level account row.
  const linkConnected = async (linked: LinkedAccount | null | undefined) => {
    // A Facebook login with no Page left (another workspace took the ticked
    // one meanwhile) links nothing: the login row is not a channel.
    if (
      !linked ||
      (linked.type === "FACEBOOK_ACCOUNT" && !linked.pages?.length)
    ) {
      setError(true);
      return;
    }
    const candidates: LinkedAccountRef[] = linked.pages?.length
      ? linked.pages.map((p) => ({ id: p.id, type: p.type, name: p.name }))
      : [{ id: linked.id, type: linked.type, name: linked.name }];
    await linkCandidates(candidates);
  };

  const handlePagePickConfirm = (externalIds: string[]) => {
    if (!pagePick) return;
    const { selectionId } = pagePick;
    void runAccountChange("messenger", async () => {
      let linked: LinkedAccount;
      try {
        linked = (await confirmLink.mutateAsync({
          selectionId,
          externalIds,
        })) as LinkedAccount;
      } catch (error) {
        // The sign-in is gone after 15 minutes: close the picker so the
        // Messenger card can start a new one.
        const statusCode =
          (error as A)?.statusCode ?? (error as A)?.body?.statusCode;
        if (statusCode === LINK_SELECTION_EXPIRED_STATUS_CODE) {
          setPagePick(null);
        }
        throw error;
      }
      setPagePick(null);
      await linkConnected(linked);
    });
  };

  const linkOAuthAccount = (
    channel: ChannelId,
    platform: string,
    code: string,
  ) =>
    runAccountChange(channel, async () => {
      // Facebook brings every Page the user manages: they tick the ones to
      // connect first.
      if (platform === "FACEBOOK_ACCOUNT") {
        setPagePick(
          await previewLink.mutateAsync({ code, platform: platform as A }),
        );
        return;
      }
      const res = await linkAccount.mutateAsync({
        code,
        platform: platform as A,
      });
      await linkConnected(
        (res.data as A)?.data as LinkedAccount | null | undefined,
      );
    });

  // Each popup's callbacks act only when that channel's popup is the one in flight.
  const oauthHandlers = (channel: ChannelId, platform: string) => ({
    onSuccess: ({ code }: { code: string }) => {
      if (pendingOAuth.current !== channel) return;
      pendingOAuth.current = null;
      void linkOAuthAccount(channel, platform, code);
    },
    onError: () => {
      if (pendingOAuth.current !== channel) return;
      pendingOAuth.current = null;
      setBusy(null);
      setError(true);
    },
    // Keeps pendingOAuth: a login page that cuts the popup off from this tab
    // (Instagram) can look closed and still send its result afterwards.
    onClosed: () => {
      if (pendingOAuth.current !== channel) return;
      setBusy(null);
    },
  });
  // Keyed by every OAuth platform, so a channel switched to oauth without a
  // popup here fails to compile instead of locking the builder.
  const openOAuth: Record<OAuthPlatform, () => void> = {
    FACEBOOK_ACCOUNT: useOAuthLogin(
      "FACEBOOK_ACCOUNT",
      oauthHandlers("messenger", "FACEBOOK_ACCOUNT"),
    ).handleLinkClick,
    ZALO_ACCOUNT: useOAuthLogin(
      "ZALO_ACCOUNT",
      oauthHandlers("zalo", "ZALO_ACCOUNT"),
    ).handleLinkClick,
    INSTAGRAM_ACCOUNT: useOAuthLogin(
      "INSTAGRAM_ACCOUNT",
      oauthHandlers("instagram", "INSTAGRAM_ACCOUNT"),
    ).handleLinkClick,
  };

  const handleCardClick = (channel: ChannelId) => {
    const connect = CHANNEL_CONNECT[channel];
    setError(false);
    if (connect.kind === "comingSoon") {
      setComingSoon((prev) => {
        const next = new Set(prev);
        if (next.has(channel)) next.delete(channel);
        else next.add(channel);
        return next;
      });
      return;
    }
    if (connect.kind === "oauth") {
      pendingOAuth.current = channel;
      setBusy(channel);
      openOAuth[connect.platform]();
      return;
    }
    // token (telegram) / widget (website): expand the inline form.
    setExpanded((prev) => (prev === channel ? null : channel));
  };

  const handleTelegramConnect = () => {
    const token = telegramToken.trim();
    if (!TELEGRAM_TOKEN_PATTERN.test(token)) {
      setTelegramError(t("accounts.create.connect.telegram.tokenInvalid"));
      return;
    }
    setTelegramError(undefined);
    return runAccountChange("telegram", async () => {
      const res = await linkAccount.mutateAsync({
        code: token,
        platform: "TELEGRAM_BOT",
      });
      const linked = (res.data as A)?.data as LinkedAccount | null | undefined;
      if (!linked) {
        setError(true);
        return;
      }
      await linkCandidates([
        { id: linked.id, type: linked.type, name: linked.name },
      ]);
      setTelegramToken("");
      setExpanded(null);
    });
  };

  const resetWidgetForm = () => {
    setWidgetName(agentName);
    setWidgetOrigins("");
    setWidgetError(undefined);
  };

  const handleWidgetProvision = () => {
    const origins = splitOrigins(widgetOrigins);
    if (!widgetName.trim() || !origins.length || !origins.every(isHttpUrl)) {
      setWidgetError(
        t("accounts.create.provision.websiteWidget.originsInvalid"),
      );
      return;
    }
    setWidgetError(undefined);
    return runAccountChange("website", async () => {
      const res = await provisionWidget.mutateAsync({
        name: widgetName.trim(),
        allowedOrigins: origins,
      });
      // The key is shown only once, so keep it even if linking fails below.
      setIssued({ kind: "WEBSITE_WIDGET", widgetKey: res.widgetKey });
      await linkCandidates([
        { id: res.id, type: "WEBSITE_WIDGET", name: widgetName.trim() },
      ]);
    });
  };

  const handleUseExisting = (account: AccountListResponseDto) =>
    runAccountChange(account.id, () =>
      linkCandidates([
        { id: account.id, type: account.type, name: account.name },
      ]),
    );

  const handleUnlink = (accountId: string) =>
    runAccountChange(accountId, async () => {
      await unlinkChatbotAccount.mutateAsync({ accounts: [accountId] });
      onAccountsUnlinked([accountId]);
    });

  const commit = () => {
    const fromAccounts = linkedAccounts
      .map((a) => channelOfAccountType(a.type))
      .filter((c): c is ChannelId => !!c);
    onAnswer(Array.from(new Set([...fromAccounts, ...comingSoon])));
  };

  const existingChannelAccounts = (unlinkedAccounts ?? []).filter((a) =>
    isConnectableAccountType(a.type),
  );

  return (
    <div className="flex w-full flex-col gap-4">
      {channelQuota.full && channelQuota.limit !== null && (
        <ChannelLimitAlert limit={channelQuota.limit} />
      )}
      <div className="grid grid-cols-2 gap-2">
        {GRID_CHANNELS.map((channel) => {
          const connect = CHANNEL_CONNECT[channel];
          const selected =
            connect.kind === "comingSoon" && comingSoon.has(channel);
          const connected = linkedAccounts.some(
            (a) => channelOfAccountType(a.type) === channel,
          );
          return (
            <button
              key={channel}
              type="button"
              aria-pressed={
                connect.kind === "comingSoon" ? selected : undefined
              }
              onClick={() => handleCardClick(channel)}
              disabled={
                accountsLocked ||
                // A connected tile re-links an existing channel, which the
                // plan limit allows.
                (channelQuota.full &&
                  connect.kind !== "comingSoon" &&
                  !connected)
              }
              className={clx(
                "flex items-center gap-2 rounded-md border p-3 text-left transition-colors duration-150 ease-out",
                "border-ui-border-base bg-ui-bg-base hover:bg-ui-bg-base-hover",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-border-interactive",
                "disabled:cursor-not-allowed disabled:opacity-60",
                selected && "border-ui-border-interactive bg-ui-bg-highlight",
              )}
            >
              {channelIcon(channel)}
              <Text size="small" weight="plus" className="flex-1">
                {t(`agentBuilder.channels.${channel}`)}
              </Text>
              {connect.kind === "comingSoon" ? (
                <Text size="xsmall" className="text-ui-fg-subtle shrink-0">
                  {t("agentBuilder.ui.comingSoon")}
                </Text>
              ) : (
                connected && (
                  <Text
                    size="xsmall"
                    className="text-ui-fg-interactive shrink-0"
                  >
                    {t("agentBuilder.ui.connected")}
                  </Text>
                )
              )}
            </button>
          );
        })}
      </div>

      {/* Below the cards: this list loads late, and above them it pushed the
          cards down mid-click. */}
      {existingChannelAccounts.length > 0 && (
        <div className="flex flex-col gap-2">
          <Text size="small" weight="plus">
            {t("agentBuilder.ui.existingChannels")}
          </Text>
          <div className="flex flex-col gap-1">
            {existingChannelAccounts.map((account) => (
              <div
                key={account.id}
                className="flex items-center gap-2 rounded-md border border-ui-border-base bg-ui-bg-base px-3 py-2"
              >
                <PlatformIcon type={account.type} size={18} />
                <Text size="small" className="flex-1 truncate">
                  {account.name}
                </Text>
                <Button
                  size="small"
                  variant="secondary"
                  isLoading={busy === account.id}
                  disabled={accountsLocked}
                  onClick={() => handleUseExisting(account)}
                >
                  {t("agentBuilder.ui.useChannel")}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {pagePick && (
        <div className="flex flex-col gap-2 rounded-md border border-ui-border-base bg-ui-bg-subtle p-3">
          <PickChannelsStep
            preview={pagePick}
            noun="page"
            isPending={busy === "messenger" || confirmLink.isPending}
            onConfirm={handlePagePickConfirm}
            onBack={() => setPagePick(null)}
          />
        </div>
      )}

      {expanded === "telegram" && (
        <div className="flex flex-col gap-2 rounded-md border border-ui-border-base bg-ui-bg-subtle p-3">
          <TelegramTokenField
            value={telegramToken}
            onChange={setTelegramToken}
            error={telegramError}
            disabled={accountsLocked}
            label={t("agentBuilder.ui.telegramTokenLabel")}
          />
          <Button
            size="small"
            isLoading={busy === "telegram"}
            disabled={accountsLocked && busy !== "telegram"}
            onClick={handleTelegramConnect}
          >
            {t("accounts.create.connect.telegram.cta")}
          </Button>
        </div>
      )}

      {expanded === "website" && !issued && (
        <div className="flex flex-col gap-2 rounded-md border border-ui-border-base bg-ui-bg-subtle p-3">
          <div className="flex flex-col gap-y-2">
            <Label htmlFor={widgetNameId} size="xsmall" weight="plus">
              {t("accounts.create.provision.nameLabel")}
            </Label>
            <Input
              id={widgetNameId}
              placeholder={t(
                "accounts.create.provision.websiteWidget.namePlaceholder",
              )}
              value={widgetName}
              onChange={(e) => setWidgetName(e.target.value)}
              disabled={accountsLocked}
            />
          </div>
          <div className="flex flex-col gap-y-2">
            <Label htmlFor={widgetOriginsId} size="xsmall" weight="plus">
              {t("agentBuilder.ui.widgetOriginsLabel")}
            </Label>
            <NoteTextarea
              id={widgetOriginsId}
              value={widgetOrigins}
              onChange={(e) => setWidgetOrigins(e.target.value)}
              disabled={accountsLocked}
              placeholder="https://shop.example.com"
              rows={3}
            />
            {widgetError && (
              <Text size="xsmall" className="text-ui-fg-error">
                {widgetError}
              </Text>
            )}
          </div>
          <Button
            size="small"
            isLoading={busy === "website"}
            disabled={accountsLocked && busy !== "website"}
            onClick={handleWidgetProvision}
          >
            {t("accounts.create.provision.cta")}
          </Button>
        </div>
      )}

      {expanded === "website" && issued && (
        <IssuedPanel
          issued={issued}
          onDone={() => {
            setExpanded(null);
            // Clears the issued key so reopening the website card shows a
            // fresh provision form instead of the last widget's panel
            // again (round 1, item 4), and resets the fields so a second
            // widget doesn't start prefilled with the last one's name/
            // origins (round 2, item 7).
            setIssued(null);
            resetWidgetForm();
          }}
        />
      )}

      {(linkedAccounts.length > 0 || comingSoon.size > 0) && (
        <div className="flex flex-wrap gap-2">
          {linkedAccounts.map((account) => (
            <div
              key={account.id}
              className="flex items-center gap-1.5 rounded-full border border-ui-border-base bg-ui-bg-base py-1 pl-1.5 pr-1"
            >
              <PlatformIcon type={account.type} size={16} />
              <Text size="xsmall">{account.name}</Text>
              <IconButton
                type="button"
                variant="transparent"
                size="small"
                isLoading={busy === account.id}
                disabled={accountsLocked && busy !== account.id}
                onClick={() => handleUnlink(account.id)}
                aria-label={t("agentBuilder.ui.unlinkChannel", {
                  name: account.name,
                })}
              >
                <XMarkMini />
              </IconButton>
            </div>
          ))}
          {Array.from(comingSoon).map((channel) => {
            const label = t(`agentBuilder.channels.${channel}`);
            return (
              <div
                key={channel}
                className="flex items-center gap-1.5 rounded-full border border-ui-border-base bg-ui-bg-base py-1 pl-2 pr-1"
              >
                <Text size="xsmall">{label}</Text>
                <IconButton
                  type="button"
                  variant="transparent"
                  size="small"
                  disabled={accountsLocked}
                  onClick={() => handleCardClick(channel)}
                  aria-label={t("agentBuilder.ui.removeChannel", {
                    name: label,
                  })}
                >
                  <XMarkMini />
                </IconButton>
              </div>
            );
          })}
        </div>
      )}

      {inUseAccounts.map((account) => (
        <Text key={account.id} size="small" className="text-ui-fg-error">
          {t("agentBuilder.ui.channelInUse", { name: account.name })}
        </Text>
      ))}

      {error && (
        <Text size="small" className="text-ui-fg-error">
          {t("agentBuilder.ui.connectFailed")}
        </Text>
      )}

      <div className="flex gap-2">
        <Button
          size="small"
          variant="secondary"
          disabled={accountsLocked}
          onClick={commit}
        >
          {t("agentBuilder.ui.connectLater")}
        </Button>
        <Button size="small" disabled={accountsLocked} onClick={commit}>
          {t("actions.next")}
        </Button>
      </div>
    </div>
  );
}
