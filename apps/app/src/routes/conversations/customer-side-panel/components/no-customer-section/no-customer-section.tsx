import { CustomerAvatar } from "@/components/common/customer-avatar";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { useConversation } from "@/hooks/api/conversations";
import { Heading, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { senderLabel } from "../../../sender-label";
import { DetailRow } from "../detail-row";

const KEY = "conversations.customer.panel";

/**
 * The panel for a chat with no customer yet (a website or API visitor who
 * has not left a phone, email or order): the usual sections, empty, and the
 * channel they wrote on, read from the conversation.
 */
export const NoCustomerSection: FC<{ conversationId?: string }> = ({
  conversationId,
}) => {
  const { t } = useTranslation();
  const { conversation } = useConversation(conversationId);
  const account = conversation?.account;
  const name = conversation ? senderLabel(conversation, t) : null;
  const channel = [
    account?.type && channelOf(account.type).label,
    account?.name,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <div className="flex flex-col gap-y-2.5 px-4 py-4">
        <Heading level="h3">{t(`${KEY}.details`)}</Heading>
        <DetailRow label={t(`${KEY}.fields.name`)} value={null} />
        <DetailRow label={t(`${KEY}.fields.phone`)} value={null} />
        <DetailRow label={t(`${KEY}.fields.email`)} value={null} />
      </div>

      <div className="border-ui-border-base border-t px-4 py-4">
        <Heading level="h3" className="mb-2">
          {t(`${KEY}.tags.title`)}
        </Heading>
        <Text size="small" className="text-ui-fg-muted">
          {t(`${KEY}.noCustomer.tags`)}
        </Text>
      </div>

      <div className="border-ui-border-base border-t px-4 py-4">
        <Heading level="h3" className="mb-2">
          {t(`${KEY}.contactPoints.title`)}
        </Heading>
        {conversation && (
          <div className="shadow-borders-base bg-ui-bg-base flex items-center gap-x-2.5 rounded-md px-3 py-2.5">
            <div className="relative">
              <CustomerAvatar
                size="small"
                photo={conversation.senderAvatar}
                seed={conversation.id}
                fallback={(name ?? "?").slice(0, 1).toUpperCase()}
              />
              <PlatformIcon
                type={account?.type}
                size={14}
                className="ring-ui-bg-base absolute -bottom-0.5 -right-0.5 rounded-full ring-2"
              />
            </div>
            <div className="flex min-w-0 flex-col">
              <Text size="small" weight="plus" className="truncate">
                {name}
              </Text>
              <Text size="xsmall" className="text-ui-fg-subtle truncate">
                {channel}
              </Text>
            </div>
          </div>
        )}
      </div>

      <div className="border-ui-border-base border-t px-4 py-4">
        <Heading level="h3" className="mb-2">
          {t(`${KEY}.marketing.title`)}
        </Heading>
        <Text size="small" className="text-ui-fg-muted">
          {t(`${KEY}.noCustomer.marketing`)}
        </Text>
      </div>
    </>
  );
};
