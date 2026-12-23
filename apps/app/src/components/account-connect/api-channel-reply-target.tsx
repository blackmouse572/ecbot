import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { Trans } from "react-i18next";

/** Says where the agent's answers go: the channel's callback URL. */
export const ApiChannelReplyTarget: FC<{ callbackUrl: string }> = ({
  callbackUrl,
}) => (
  <Text size="small" className="text-ui-fg-subtle">
    <Trans
      i18nKey="accounts.apiChannel.usage.replyTarget"
      components={{
        url: <span className="break-all font-mono text-xs">{callbackUrl}</span>,
      }}
    />
  </Text>
);
