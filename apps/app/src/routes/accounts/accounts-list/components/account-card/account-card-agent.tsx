import { AgentLinkDrawer } from "@/routes/accounts/accounts-details/components/account-chatbot-section/agent-link-drawer";
import { PlusMini } from "@medusajs/icons";
import { Button } from "@medusajs/ui";
import type { AccountListResponseDto } from "@repo/client";
import { type FC, useState } from "react";
import { useTranslation } from "react-i18next";
import { AccountChatbotCell } from "../account-list-table/account-chatbot-cell";

type Props = {
  accountId: string;
  chatbot: AccountListResponseDto["chatbot"];
};

/**
 * The card's footer: the agent answering on the channel, or Chọn agent, which
 * opens the same picker as the channel page.
 */
export const AccountCardAgent: FC<Props> = ({ accountId, chatbot }) => {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);

  if (chatbot) {
    return (
      <div className="relative z-10 min-w-0">
        <AccountChatbotCell chatbot={chatbot} />
      </div>
    );
  }

  return (
    <>
      <Button
        size="small"
        variant="secondary"
        className="relative z-10"
        onClick={() => setPicking(true)}
      >
        <PlusMini />
        {t("accounts.details.noChatbot.drawerTitle")}
      </Button>
      {/* Mounted on demand: it loads the agent list, once per card. */}
      {picking && (
        <AgentLinkDrawer
          isOpen
          onClose={() => setPicking(false)}
          accountId={accountId}
        />
      )}
    </>
  );
};
