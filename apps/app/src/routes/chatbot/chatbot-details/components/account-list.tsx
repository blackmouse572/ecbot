import { useFailingChannelFix } from "@/components/account-connect/use-failing-channel-fix";
import { Dither } from "@/components/common/dither/dither";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useUnlinkChatbotAccount } from "@/hooks/api/chatbot";
import { useDate } from "@/hooks/use-date";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { AccountStatusCell } from "@/routes/accounts/accounts-list/components/account-list-table/account-status-cell";
import { ROUTES } from "@/routes/constants";
import { ArrowUpRightOnBox, PlusMini, XMarkMini } from "@medusajs/icons";
import {
  Button,
  Container,
  Heading,
  IconButton,
  Text,
  toast,
  usePrompt,
} from "@medusajs/ui";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { NoRecords } from "@repo/ui/common-components";
import { IconPlugConnected } from "@tabler/icons-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { PlatformIcon } from "../../../../components/platform-icon/platform-icon";
import { AccountLinkDrawer } from "./account-link-drawer";

type LinkedAccount = ChatbotGetDetailResponseDto["accounts"][number];

/** Deep link to the accounts list, pre-filtered to one chatbot. */
const useLinkedAccountsHref = (chatbotId: string) => {
  const { workspaceSlug: slug } = useWorkspaceParams();

  return `/${slug}/${ROUTES.Accounts}?chatbot=${chatbotId}`;
};

type LinkedAccountRowProps = {
  account: LinkedAccount;
  /** Unlink is in flight for this row, so its button is held disabled. */
  busy: boolean;
  onUnlink: () => void;
};

/**
 * One linked channel with its real state, as the Kênh list shows it. A
 * channel whose replies keep failing says since when, and carries the fix
 * (Kết nối lại) right on the row; on a phone the fix goes under the line.
 */
const LinkedAccountRow = ({
  account,
  busy,
  onUnlink,
}: LinkedAccountRowProps) => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const failing = account.status === "ACTIVE" && !!account.sendFailingSince;
  const fix = useFailingChannelFix(account);
  const fixButton = failing && fix && (
    <Button size="small" variant="secondary" asChild>
      <Link to={fix.to}>{fix.label}</Link>
    </Button>
  );

  const status = (
    <AccountStatusCell
      status={account.status}
      failing={failing}
      repliesPaused={account.repliesPaused}
    />
  );
  const unlinkButton = (
    <IconButton
      variant="transparent"
      size="small"
      className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
      aria-label={t("accounts.list.action.unlink")}
      onClick={onUnlink}
      disabled={busy}
    >
      <XMarkMini />
    </IconButton>
  );
  const failingLine = failing && (
    <Text size="xsmall" className="text-ui-tag-orange-text">
      {t("chatbot.details.channels.failingSince", {
        time: getShortDate(account.sendFailingSince, { inSentence: true }),
      })}
    </Text>
  );

  // A phone stacks the row: name and state, the failing line, then the fix,
  // with the dither in the corner below the line (Doop 02f).
  if (isPhone) {
    return (
      <li className="group relative flex items-start gap-x-3 overflow-hidden px-4 py-3">
        {failing && (
          <Dither tone="orange" origin="bottom-right" width={120} height={48} />
        )}
        <PlatformIcon size={24} type={account.type} className="shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-y-1">
          <div className="flex w-full items-center justify-between gap-x-2">
            <Text size="small" className="min-w-0 truncate">
              {account.name}
            </Text>
            <div className="flex shrink-0 items-center">
              {status}
              {unlinkButton}
            </div>
          </div>
          {failingLine}
          {fixButton}
        </div>
      </li>
    );
  }

  return (
    <li className="group relative flex items-center gap-x-3 overflow-hidden px-6 py-3">
      <PlatformIcon size={24} type={account.type} className="shrink-0" />
      <div className="flex min-w-0 flex-col items-start gap-y-1">
        <Text size="small" className="max-w-full truncate">
          {account.name}
        </Text>
        {failingLine}
      </div>
      {/* The space between the name and the controls: the dither lives here,
          away from any text. */}
      <div className="relative min-w-0 flex-1 self-stretch">
        {failing && (
          <Dither tone="orange" origin="right" width={140} height={48} />
        )}
      </div>
      <div className="relative flex shrink-0 items-center gap-x-2">
        {fixButton}
        {status}
        {unlinkButton}
      </div>
    </li>
  );
};

interface AccountListProps {
  item: Pick<ChatbotGetDetailResponseDto, "id">;
  accounts: LinkedAccount[];
}

/** "Kênh đang trả lời": the channels the agent answers on, as its own card. */
export function AccountList({ item, accounts }: AccountListProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { workspaceSlug: slug } = useWorkspaceParams();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const accountsHref = useLinkedAccountsHref(item.id);
  const prompt = usePrompt();
  const unlink = useUnlinkChatbotAccount(item.id);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);
  const linkLabel = t("chatbot.details.general.linkChannel");

  const confirmUnlink = async (account: LinkedAccount) => {
    const confirmed = await prompt({
      title: t("accounts.unlink.confirm.title"),
      description: t("accounts.unlink.confirm.description"),
      confirmText: t("accounts.unlink.confirm.confirmButton"),
      cancelText: t("actions.cancel"),
      variant: "danger",
    });

    if (!confirmed) return;

    setUnlinkingId(account.id);
    try {
      await unlink.mutateAsync({ accounts: [account.id] });
      toast.success(t("accounts.unlink.success"));
    } catch {
      toast.error(t("accounts.unlink.error"));
    } finally {
      setUnlinkingId(null);
    }
  };

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between gap-x-2 px-6 py-4">
        <Heading level="h2" className="min-w-0 truncate">
          {t("chatbot.details.general.channels")}
        </Heading>
        <div className="flex shrink-0 items-center gap-x-1">
          {isPhone ? (
            <IconButton
              variant="transparent"
              size="small"
              aria-label={linkLabel}
              onClick={() => setDrawerOpen(true)}
            >
              <PlusMini />
            </IconButton>
          ) : (
            <Button
              size="small"
              variant="transparent"
              className="whitespace-nowrap"
              onClick={() => setDrawerOpen(true)}
            >
              <PlusMini />
              {linkLabel}
            </Button>
          )}
          <Link to={accountsHref} state={{ prev: pathname }}>
            <IconButton
              variant="transparent"
              size="small"
              aria-label={t("accounts.title")}
            >
              <ArrowUpRightOnBox />
            </IconButton>
          </Link>
        </div>
      </div>
      {accounts.length > 0 ? (
        <ul className="divide-y">
          {accounts.map((account) => (
            <LinkedAccountRow
              key={account.id}
              account={account}
              busy={unlinkingId === account.id}
              onUnlink={() => confirmUnlink(account)}
            />
          ))}
        </ul>
      ) : (
        <div className="px-6 py-4">
          <NoRecords
            size="small"
            title={t("chatbot.details.noAccounts")}
            message={t("chatbot.details.noAccountsDescription")}
            action={{
              to: `/${slug}/${ROUTES.Accounts}/create`,
              label: t("actions.connectChannel"),
            }}
            icon={<IconPlugConnected />}
          />
        </div>
      )}

      <AccountLinkDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        chatbotId={item.id}
      />
    </Container>
  );
}
