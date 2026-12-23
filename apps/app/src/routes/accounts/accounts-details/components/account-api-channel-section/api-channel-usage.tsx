import { SECRET_PLACEHOLDER } from "@/components/account-connect/api-channel-curl";
import { ApiChannelReplyTarget } from "@/components/account-connect/api-channel-reply-target";
import { ApiChannelTestCommand } from "@/components/account-connect/api-channel-test-command";
import { useAccountChatbot } from "@/hooks/api";
import { docsUrl } from "@/libs/docs-url";
import { ArrowUpRightOnBox } from "@medusajs/icons";
import { Heading, Text } from "@medusajs/ui";
import { useState, type FC } from "react";
import { Trans, useTranslation } from "react-i18next";
import { AgentLinkDrawer } from "../account-chatbot-section/agent-link-drawer";

type ApiChannelUsageProps = {
  accountId: string;
  accountKey: string;
  callbackUrl?: string | null;
  /** Missing when the member may not change the secret. */
  onRotate?: () => void;
};

const LINK_CLASS =
  "text-ui-fg-interactive hover:text-ui-fg-interactive-hover txt-compact-small-plus";

/** How to use the channel's secret, kept on the page for later. */
export const ApiChannelUsage: FC<ApiChannelUsageProps> = ({
  accountId,
  accountKey,
  callbackUrl,
  onRotate,
}) => {
  const { t, i18n } = useTranslation();
  const { chatbot, isLoading, isError } = useAccountChatbot(accountId);
  const [linking, setLinking] = useState(false);
  const hasNoAgent = !isLoading && !isError && !chatbot;

  return (
    <div className="flex flex-col gap-y-3 px-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading level="h3">{t("accounts.apiChannel.usage.sendTitle")}</Heading>
        <a
          href={`${docsUrl("channels", i18n.language)}#rest-api`}
          target="_blank"
          rel="noreferrer"
          className={`${LINK_CLASS} inline-flex items-center gap-x-1`}
        >
          {t("accounts.apiChannel.usage.guide")}
          <ArrowUpRightOnBox />
        </a>
      </div>
      <Text size="small" className="text-ui-fg-subtle">
        <Trans
          i18nKey="accounts.apiChannel.usage.replaceSecret"
          components={{
            secret: (
              <mark className="bg-ui-tag-orange-bg text-ui-tag-orange-text rounded px-0.5 font-mono text-xs font-medium">
                {SECRET_PLACEHOLDER}
              </mark>
            ),
          }}
        />
        {onRotate && (
          <>
            {" "}
            {t("accounts.apiChannel.usage.lostSecret")}{" "}
            <button type="button" className={LINK_CLASS} onClick={onRotate}>
              {t("accounts.apiChannel.rotate.action")}
            </button>
          </>
        )}
      </Text>
      <ApiChannelTestCommand accountKey={accountKey} />
      {callbackUrl && <ApiChannelReplyTarget callbackUrl={callbackUrl} />}
      {hasNoAgent && (
        <Text size="small" className="text-ui-fg-subtle">
          {t("accounts.apiChannel.usage.noAgent")}{" "}
          <button
            type="button"
            className={LINK_CLASS}
            onClick={() => setLinking(true)}
          >
            {t("accounts.apiChannel.usage.linkAgent")}
          </button>
        </Text>
      )}
      {/* The drawer loads the agent list as soon as it mounts. */}
      {(hasNoAgent || linking) && (
        <AgentLinkDrawer
          isOpen={linking}
          onClose={() => setLinking(false)}
          accountId={accountId}
        />
      )}
    </div>
  );
};
