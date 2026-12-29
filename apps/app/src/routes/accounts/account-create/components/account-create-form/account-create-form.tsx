import {
  canImportHistory,
  platformImportsHistory,
} from "@/components/account-history-import";
import { IssuedPanel } from "@/components/account-connect/issued-panel";
import { CHANNELS } from "@/components/platform-icon/channel-catalog";
import { LegalText } from "@/components/common";
import type { Issued } from "@/components/account-connect/issued";
import {
  TELEGRAM_TOKEN_PATTERN,
  TelegramTokenField,
} from "@/components/channel-connect/telegram-token-field";
import { RouteFocusModal, useRouteModal } from "@/components/modals";
import { getAvatarFallback } from "@/components/utils/avatar-fallback";
import { KeyboundForm } from "@/components/utils/keybound-form";
import {
  useChannelQuota,
  useConfirmAccountLink,
  useLinkAccount,
  usePreviewAccountLink,
  type AccountLinkPreviewResponseDto,
} from "@/hooks/api";
import { useOAuthLogin } from "@/hooks/use-oauth-login";
import { useUISound } from "@/modules/sound";
import { ChannelLimitAlert } from "@/components/channel-connect/channel-limit-alert";
import {
  Alert,
  Avatar,
  Button,
  Checkbox,
  Container,
  Divider,
  Heading,
  ProgressTabs,
  type ProgressStatus,
  StatusBadge,
  Tabs,
  Text,
  toast,
} from "@medusajs/ui";
import type {
  AccountGetDetailResponseDto,
  AccountLinkSkippedPageResponseDto,
} from "@repo/client";
import { Form } from "@repo/ui/common-components";
import { isPersonalAccountType } from "@/routes/chatbot/chatbot-create/agent-builder/channel-accounts";
import { useId, useState } from "react";
import { useForm, useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { ProvisionStep } from "./provision-step";
import { isProvisionedPlatform } from "./provisioned-platforms";
import { AccountTypeCell } from "@/routes/accounts/accounts-list/components/account-list-table/account-type-cell";
import { ImportStep } from "./import-step";
import { PickChannelsStep } from "./pick-channels-step";
import {
  LINK_SELECTION_EXPIRED_STATUS_CODE,
  PICK_CHANNEL_NOUN,
} from "./constants";
import { LinkAgentStep } from "./link-agent-step";
import { SkippedPageCard } from "./skipped-page-card";
import { StepTrigger } from "./step-trigger";
import { linkableAccounts, type LinkableAccount } from "./linkable-accounts";
import { WhatsAppCredentialFields } from "./whatsapp-credential-fields";

// ─── Step definitions ────────────────────────────────────────────────────────

const TAB = {
  PLATFORM: "PLATFORM",
  CONNECT: "CONNECT",
  PICK: "PICK",
  SUCCESS: "SUCCESS",
  IMPORT: "IMPORT",
  AGENT: "AGENT",
} as const;

type TabKey = keyof typeof TAB;
type TabState = Record<TabKey, ProgressStatus>;

const initialTabState: TabState = {
  PLATFORM: "in-progress",
  CONNECT: "not-started",
  PICK: "not-started",
  SUCCESS: "not-started",
  IMPORT: "not-started",
  AGENT: "not-started",
};

// ─── Platform config ──────────────────────────────────────────────────────────

// The connect-channel choices come from the shared channel catalog.
const PLATFORMS = CHANNELS.map((c) => ({
  value: c.connectAs,
  label: c.label,
  icon: <img src={c.icon} alt={c.label} className="size-8" />,
  comingSoon: c.comingSoon,
}));

type AccountLinkFormValues = {
  platform: string | null;
  acceptedTerms: boolean;
  botToken: string;
  phoneNumberId: string;
  accessToken: string;
};

/** A platform the dialog can connect right now, so a link may open on it. */
function connectablePlatform(platform?: string | null): string | null {
  const match = PLATFORMS.find((p) => p.value === platform && !p.comingSoon);
  return match?.value ?? null;
}

export const AccountCreateForm = ({
  initialPlatform,
}: {
  /** From `?platform=`: open on that platform's connect step. */
  initialPlatform?: string | null;
}) => {
  const { t } = useTranslation();
  const { handleSuccess } = useRouteModal();
  const preset = connectablePlatform(initialPlatform);

  const form = useForm<AccountLinkFormValues>({
    defaultValues: {
      platform: preset,
      acceptedTerms: false,
      botToken: "",
      phoneNumberId: "",
      accessToken: "",
    },
    mode: "onChange",
  });

  const [tab, setTab] = useState<TabKey>(preset ? "CONNECT" : "PLATFORM");
  const [tabState, setTabState] = useState<TabState>(
    preset
      ? { ...initialTabState, PLATFORM: "completed", CONNECT: "in-progress" }
      : initialTabState,
  );
  const [linkedData, setLinkedData] = useState<
    | (AccountGetDetailResponseDto & {
        pages: AccountGetDetailResponseDto[];
        skippedPages?: AccountLinkSkippedPageResponseDto[];
      })
    | null
  >(null);
  // The eccho-issued channels produce a credential rather than a linked
  // account, so they fill the last step with this instead of `linkedData`.
  const [issued, setIssued] = useState<Issued | null>(null);
  // The new channels an agent can be linked to in the last step.
  const [agentAccounts, setAgentAccounts] = useState<LinkableAccount[]>([]);

  const { mutateAsync, isPending } = useLinkAccount();
  const previewLink = usePreviewAccountLink();
  const confirmLink = useConfirmAccountLink();
  // The channels a Facebook or WhatsApp sign-in offers, waiting to be picked.
  const [preview, setPreview] = useState<AccountLinkPreviewResponseDto | null>(
    null,
  );
  const channelQuota = useChannelQuota();

  const playSound = useUISound();

  const selectedPlatform = form.watch("platform");

  const goToTab = (next: TabKey, completeCurrent: TabKey) => {
    setTabState((prev) => ({
      ...prev,
      [completeCurrent]: "completed",
      [next]: "in-progress",
    }));
    setTab(next);
  };

  const handlePlatformSelect = (value: string) => {
    form.setValue("platform", value);
    form.setValue("acceptedTerms", false);
    goToTab("CONNECT", "PLATFORM");
  };

  const handleBack = () => {
    form.setValue("acceptedTerms", false);
    form.setValue("botToken", "");
    form.setValue("phoneNumberId", "");
    form.setValue("accessToken", "");
    setIssued(null);
    setTabState((prev) => ({
      ...prev,
      PLATFORM: "in-progress",
      CONNECT: "not-started",
    }));
    setTab("PLATFORM");
  };

  const handleIssued = (result: Issued, account: LinkableAccount) => {
    setIssued(result);
    setAgentAccounts(linkableAccounts([account]));
    playSound("connect");
    goToTab("SUCCESS", "CONNECT");
  };

  const showLinked = (data: A, from: TabKey) => {
    setLinkedData(data);
    if (data) {
      setAgentAccounts(
        linkableAccounts(data.pages?.length ? data.pages : [data]),
      );
    }
    playSound("connect");
    goToTab("SUCCESS", from);
  };

  const showLinkError = (error: unknown) => {
    console.error("Failed to link account:", error);
    const message = (error as A)?.body?.message ?? (error as A)?.message ?? "";
    toast.error(t("accounts.link.error", { error: message }));
  };

  // Facebook and WhatsApp sign-ins bring several channels: the user picks
  // which connect. A pasted WhatsApp number ("id:token") is just that one.
  const pickNoun = selectedPlatform
    ? PICK_CHANNEL_NOUN[selectedPlatform]
    : undefined;

  const handleOAuthSuccess = async ({ code }: { code: string }) => {
    if (!selectedPlatform) return;
    try {
      if (pickNoun && !code.includes(":")) {
        setPreview(
          await previewLink.mutateAsync({
            code,
            platform: selectedPlatform as A,
          }),
        );
        goToTab("PICK", "CONNECT");
        return;
      }
      const res = await mutateAsync({ code, platform: selectedPlatform as A });
      showLinked((res.data as A)?.data ?? null, "CONNECT");
    } catch (error) {
      showLinkError(error);
    }
  };

  const backToSignIn = () => {
    setPreview(null);
    setTabState((prev) => ({
      ...prev,
      CONNECT: "in-progress",
      PICK: "not-started",
    }));
    setTab("CONNECT");
  };

  const handlePickConfirm = async (externalIds: string[]) => {
    if (!preview) return;
    try {
      showLinked(
        await confirmLink.mutateAsync({
          selectionId: preview.selectionId,
          externalIds,
        }),
        "PICK",
      );
    } catch (error) {
      showLinkError(error);
      // The sign-in is gone after 15 minutes: only a new one can connect.
      const statusCode =
        (error as A)?.statusCode ?? (error as A)?.body?.statusCode;
      if (statusCode === LINK_SELECTION_EXPIRED_STATUS_CODE) {
        backToSignIn();
      }
    }
  };

  // The Import step shows for platforms that can import old messages, and
  // runs only for the new channels that can.
  const showImportStep = platformImportsHistory(selectedPlatform);
  const importAccounts = agentAccounts.filter((account) =>
    canImportHistory(account.type),
  );

  // With nothing an agent can answer on, connecting is the last step.
  const handleConnectedDone = () => {
    if (importAccounts.length > 0) return goToTab("IMPORT", "SUCCESS");
    return agentAccounts.length > 0
      ? goToTab("AGENT", "SUCCESS")
      : handleSuccess?.();
  };

  return (
    <RouteFocusModal.Form form={form}>
      <KeyboundForm className="flex h-full flex-col">
        <ProgressTabs
          value={tab}
          className="flex h-full flex-col overflow-hidden"
        >
          <RouteFocusModal.Header>
            <div className="-my-2 w-full min-w-0 border-l">
              <ProgressTabs.List>
                <StepTrigger value={TAB.PLATFORM} status={tabState.PLATFORM}>
                  {t("accounts.create.steps.platform")}
                </StepTrigger>
                <StepTrigger value={TAB.CONNECT} status={tabState.CONNECT}>
                  {t("accounts.create.steps.connect")}
                </StepTrigger>
                {pickNoun && (
                  <StepTrigger value={TAB.PICK} status={tabState.PICK}>
                    {t("accounts.create.steps.pick")}
                  </StepTrigger>
                )}
                <StepTrigger value={TAB.SUCCESS} status={tabState.SUCCESS}>
                  {t("accounts.create.steps.success")}
                </StepTrigger>
                {showImportStep && (
                  <StepTrigger value={TAB.IMPORT} status={tabState.IMPORT}>
                    {t("accounts.create.steps.import")}
                  </StepTrigger>
                )}
                <StepTrigger value={TAB.AGENT} status={tabState.AGENT}>
                  {t("accounts.create.steps.agent")}
                </StepTrigger>
              </ProgressTabs.List>
            </div>
          </RouteFocusModal.Header>

          <RouteFocusModal.Body className="flex min-h-0 flex-col items-center overflow-y-auto px-4 py-8 sm:p-16">
            <ProgressTabs.Content
              value={TAB.PLATFORM}
              className="w-full flex justify-center"
            >
              <PlatformStep
                onSelect={handlePlatformSelect}
                fullAt={channelQuota.full ? channelQuota.limit : null}
              />
            </ProgressTabs.Content>

            <ProgressTabs.Content
              value={TAB.CONNECT}
              className="w-full flex justify-center"
            >
              {selectedPlatform &&
                (isProvisionedPlatform(selectedPlatform) ? (
                  // eccho issues these credentials itself, so there is no code
                  // to exchange and no generic success step to hand off to —
                  // the secret is shown once, right here.
                  <ProvisionStep
                    platform={selectedPlatform}
                    onBack={handleBack}
                    onIssued={handleIssued}
                  />
                ) : (
                  <ConnectStep
                    platform={selectedPlatform}
                    isPending={isPending || previewLink.isPending}
                    onBack={handleBack}
                    onOAuthSuccess={handleOAuthSuccess}
                    fullAt={channelQuota.full ? channelQuota.limit : null}
                  />
                ))}
            </ProgressTabs.Content>

            <ProgressTabs.Content
              value={TAB.PICK}
              className="w-full flex justify-center"
            >
              {preview && pickNoun && (
                <PickChannelsStep
                  preview={preview}
                  noun={pickNoun}
                  isPending={confirmLink.isPending}
                  onConfirm={handlePickConfirm}
                  onBack={backToSignIn}
                />
              )}
            </ProgressTabs.Content>

            <ProgressTabs.Content
              value={TAB.SUCCESS}
              className="w-full flex justify-center"
            >
              {issued ? (
                <IssuedPanel
                  issued={issued}
                  doneLabel={t("actions.continued")}
                  onDone={handleConnectedDone}
                />
              ) : (
                linkedData && (
                  <SuccessStep data={linkedData} onDone={handleConnectedDone} />
                )
              )}
            </ProgressTabs.Content>

            <ProgressTabs.Content
              value={TAB.IMPORT}
              className="w-full flex justify-center"
            >
              {importAccounts.length > 0 && (
                <ImportStep
                  accounts={importAccounts}
                  onDone={() => goToTab("AGENT", "IMPORT")}
                />
              )}
            </ProgressTabs.Content>

            <ProgressTabs.Content
              value={TAB.AGENT}
              className="w-full flex justify-center"
            >
              {agentAccounts.length > 0 && (
                <LinkAgentStep
                  accounts={agentAccounts}
                  onDone={() => handleSuccess?.()}
                />
              )}
            </ProgressTabs.Content>
          </RouteFocusModal.Body>
        </ProgressTabs>
      </KeyboundForm>
    </RouteFocusModal.Form>
  );
};

function PlatformStep({
  onSelect,
  fullAt,
}: {
  onSelect: (value: string) => void;
  /** The plan's channel limit once it is reached; null while there is room. */
  fullAt: number | null;
}) {
  const { t } = useTranslation();
  const soonId = useId();
  const ready = PLATFORMS.filter((p) => !p.comingSoon);
  const soon = CHANNELS.filter((c) => c.comingSoon);
  return (
    <div className="flex w-full max-w-[720px] flex-col gap-y-6">
      <Heading>{t("accounts.create.platform.title")}</Heading>
      {fullAt !== null && <ChannelLimitAlert limit={fullAt} />}
      <div className="flex flex-col gap-y-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ready.map((p) => (
            <button
              key={p.value}
              type="button"
              disabled={fullAt !== null}
              onClick={() => onSelect(p.value)}
              className={
                fullAt !== null
                  ? "flex cursor-not-allowed items-center gap-x-3 rounded-lg border border-ui-border-base bg-ui-bg-disabled p-4 text-left opacity-60"
                  : "flex items-center gap-x-3 rounded-lg border border-ui-border-base bg-ui-bg-base p-4 text-left transition-colors hover:bg-ui-bg-base-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-border-interactive"
              }
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-ui-border-base bg-ui-bg-subtle">
                {p.icon}
              </div>
              <div className="min-w-0">
                <Text size="small" weight="plus">
                  {p.label}
                </Text>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  {t(`accounts.create.platform.options.${p.value}`)}
                </Text>
              </div>
            </button>
          ))}
        </div>
        {/* Not connectable yet: one quiet row of logos, never a card to tap. */}
        {soon.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-ui-border-base bg-ui-bg-subtle px-4 py-3">
            <Text
              id={soonId}
              size="small"
              weight="plus"
              className="text-ui-fg-subtle"
            >
              {t("accounts.create.platform.roadmap")}
            </Text>
            <ul
              aria-labelledby={soonId}
              className="flex flex-wrap items-center gap-x-4 gap-y-2"
            >
              {soon.map((c) => (
                <li
                  key={c.key}
                  className="flex items-center gap-x-1.5 text-ui-fg-muted"
                >
                  <img
                    src={c.icon}
                    alt=""
                    className="size-[18px] opacity-70 grayscale"
                  />
                  <Text size="small">{c.label}</Text>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

type WhatsAppTab = "oauth" | "manual";

function AcceptTermsField() {
  const form = useFormContext<AccountLinkFormValues>();
  return (
    <Form.Field
      name="acceptedTerms"
      control={form.control}
      render={({ field }) => (
        <Form.Item className="flex-row items-center gap-x-2">
          <Form.Control>
            <Checkbox
              {...field}
              value={field.value.toString()}
              checked={field.value}
              onCheckedChange={field.onChange}
              className="mb-0"
            />
          </Form.Control>
          <Form.Label>
            <LegalText i18nKey="accounts.link.acceptTerms" />
          </Form.Label>
          <Form.ErrorMessage />
        </Form.Item>
      )}
    />
  );
}

function ConnectStep({
  platform,
  isPending,
  onBack,
  onOAuthSuccess,
  fullAt = null,
}: {
  platform: string;
  isPending: boolean;
  onBack: () => void;
  onOAuthSuccess: (data: { code: string }) => void;
  /** Set when the plan is full: reconnecting still works, new channels don't. */
  fullAt?: number | null;
}) {
  const { t } = useTranslation();
  const form = useFormContext<AccountLinkFormValues>();
  const acceptedTerms = useWatch({
    control: form.control,
    name: "acceptedTerms",
  });

  const meta = PLATFORMS.find((p) => p.value === platform);
  const isTelegram = platform === "TELEGRAM_BOT";
  const isWhatsApp = platform === "WHATSAPP_BUSINESS";
  // WhatsApp connects through Meta's signup popup; pasting credentials is a fallback.
  const [whatsAppTab, setWhatsAppTab] = useState<WhatsAppTab>("oauth");
  // Platforms linked by pasting a credential instead of an OAuth popup.
  const manualKey = isTelegram
    ? "telegram"
    : isWhatsApp && whatsAppTab === "manual"
      ? "whatsapp"
      : null;

  const { handleLinkClick } = useOAuthLogin(platform, {
    onSuccess: onOAuthSuccess,
    // A blocked popup reports a raw code; show a translated message instead.
    onError: (err) =>
      toast.error(
        err === "popup-blocked"
          ? t("agentBuilder.ui.connectFailed")
          : t("accounts.link.error", { error: err }),
      ),
  });

  const handleManualConnect = form.handleSubmit((values) => {
    onOAuthSuccess({
      // The link endpoint takes one `code`; Meta tokens contain no `:`.
      code: isWhatsApp
        ? `${values.phoneNumberId.trim()}:${values.accessToken.trim()}`
        : values.botToken.trim(),
    });
  });

  return (
    <div className="flex w-full max-w-[720px] flex-col gap-y-8">
      <div className="flex items-center gap-x-3">
        {meta && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-ui-border-base bg-ui-bg-subtle">
            {meta.icon}
          </div>
        )}
        <div>
          <Heading>
            {t("accounts.create.connect.title", { platform: meta?.label })}
          </Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {manualKey
              ? t(`accounts.create.connect.${manualKey}.description`)
              : t("accounts.create.connect.description")}
          </Text>
        </div>
      </div>

      <div className="flex w-full flex-col gap-y-4">
        {fullAt !== null && <ChannelLimitAlert limit={fullAt} reconnect />}
        {platform === "THREADS_ACCOUNT" && (
          <Alert variant="warning">
            {t("accounts.create.connect.threads.notice")}
          </Alert>
        )}
        {isTelegram ? (
          <Form.Field
            name="botToken"
            control={form.control}
            rules={{
              required: t("accounts.create.connect.telegram.tokenLabel"),
              pattern: {
                value: TELEGRAM_TOKEN_PATTERN,
                message: t("accounts.create.connect.telegram.tokenInvalid"),
              },
            }}
            render={({ field, fieldState }) => (
              <TelegramTokenField
                ref={field.ref}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={fieldState.error?.message}
              />
            )}
          />
        ) : isWhatsApp ? (
          <Tabs
            value={whatsAppTab}
            onValueChange={(value) => setWhatsAppTab(value as WhatsAppTab)}
          >
            <Tabs.List>
              <Tabs.Trigger value="oauth">
                {t("accounts.create.connect.whatsapp.tabs.oauth")}
              </Tabs.Trigger>
              <Tabs.Trigger value="manual">
                {t("accounts.create.connect.whatsapp.tabs.manual")}
              </Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content value="oauth" className="pt-4">
              <AcceptTermsField />
            </Tabs.Content>
            <Tabs.Content value="manual" className="flex flex-col gap-y-4 pt-4">
              <WhatsAppCredentialFields />
            </Tabs.Content>
          </Tabs>
        ) : (
          <AcceptTermsField />
        )}

        <div className="flex gap-x-2">
          <Button type="button" variant="secondary" onClick={onBack}>
            {t("actions.back")}
          </Button>
          {manualKey ? (
            <Button
              type="button"
              onClick={handleManualConnect}
              disabled={!form.formState.isValid}
              isLoading={isPending}
            >
              {t(`accounts.create.connect.${manualKey}.cta`)}
            </Button>
          ) : (
            <Button
              type="button"
              onClick={handleLinkClick}
              disabled={!acceptedTerms}
              isLoading={isPending}
            >
              {t("accounts.create.connect.cta", { platform: meta?.label })}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function SuccessStep({
  data,
  onDone,
}: {
  data: AccountGetDetailResponseDto & {
    pages: AccountGetDetailResponseDto[];
    skippedPages?: AccountLinkSkippedPageResponseDto[];
  };
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const skippedPages = data.skippedPages ?? [];
  // A personal profile only parents its pages, so its card shows only when
  // there is nothing else to show.
  const showProfile =
    !isPersonalAccountType(data.type) ||
    (!data.pages?.length && !skippedPages.length);
  return (
    <div className="flex w-full max-w-[720px] flex-col gap-y-8">
      <div className="flex items-start justify-between gap-x-4">
        <div>
          <Heading>{t("accounts.link.success.title")}</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {t("accounts.link.success.description")}
          </Text>
        </div>
        <Button variant="secondary" className="shrink-0" onClick={onDone}>
          {t("actions.continued")}
        </Button>
      </div>

      <div className="space-y-4">
        {showProfile && (
          <Container className="flex gap-4 items-center">
            <Avatar
              src={data.avatar}
              size="large"
              fallback={getAvatarFallback(data.name)}
            />
            <div className="flex min-w-0 flex-1 flex-col justify-center">
              <Text size="base" className="truncate">
                {data.name}
              </Text>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:divide-x sm:[&>*]:px-4 sm:[&>*]:first:pl-0">
                <Text size="small" className="text-ui-fg-subtle">
                  {data.slug}
                </Text>
                <AccountTypeCell type={data.type} />
              </div>
            </div>
            <StatusBadge color="green" className="h-fit shrink-0">
              {t("accounts.details.statuses.active.title")}
            </StatusBadge>
          </Container>
        )}

        {data.pages?.length > 0 && (
          <>
            <Divider variant="dashed" />
            {data.pages.map((page) => (
              <Container key={page.id} className="flex gap-4 items-center">
                <Avatar
                  src={page.avatar}
                  size="large"
                  fallback={getAvatarFallback(page.name)}
                />
                <div className="flex min-w-0 flex-1 flex-col justify-center">
                  <Text size="base" className="truncate">
                    {page.name}
                  </Text>
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:divide-x sm:[&>*]:px-4 sm:[&>*]:first:pl-0">
                    <Text size="small" className="text-ui-fg-subtle">
                      {page.slug}
                    </Text>
                    <AccountTypeCell type={page.type} />
                  </div>
                </div>
                <StatusBadge color="green" className="h-fit shrink-0">
                  {t("accounts.details.statuses.active.title")}
                </StatusBadge>
              </Container>
            ))}
          </>
        )}

        {skippedPages.length > 0 && (
          <>
            <Divider variant="dashed" />
            {skippedPages.map((page) => (
              <SkippedPageCard key={page.externalId} page={page} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
