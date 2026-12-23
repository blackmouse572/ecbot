import { useDate } from "@/hooks/use-date";
import { CHATBOT_TYPE_CONFIG } from "@/routes/chatbot/constants";
import { Checkbox, Text, clx } from "@medusajs/ui";
import type { ChatbotListResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ChatbotActiveSwitch } from "../../../components/chatbot-active-switch";
import { ChatbotActions } from "../chatbot-list-table/chatbot-actions";
import { ChatbotNameCell } from "../chatbot-list-table/chatbot-name-cell";
import { ChatbotTypeBadge } from "../chatbot-list-table/chatbot-type-badge";
import { ChatbotCardChannels } from "./chatbot-card-channels";

type Props = {
  item: Pick<
    ChatbotListResponseDto,
    | "id"
    | "name"
    | "avatar"
    | "status"
    | "type"
    | "accounts"
    | "createdAt"
    | "updatedAt"
  >;
  /** Conversations in the last 7 days; undefined until the counts load. */
  conversations?: number;
  /** "Chọn nhiều" is on, so the card shows its checkbox. */
  selecting: boolean;
  selected: boolean;
  onSelectedChange: (selected: boolean) => void;
};

type ChatbotType = keyof typeof CHATBOT_TYPE_CONFIG;

/**
 * One agent on the agent list: who it is, how busy it was this week, the
 * channels it answers on and whether it runs. The name opens the agent page;
 * the switch, menu and channel links work in place.
 */
export const ChatbotCard: FC<Props> = ({
  item,
  conversations,
  selecting,
  selected,
  onSelectedChange,
}) => {
  const { t, i18n } = useTranslation();
  const { getFullDate } = useDate();
  const config = CHATBOT_TYPE_CONFIG[item.type as ChatbotType];

  return (
    <article
      className={clx(
        "bg-ui-bg-base shadow-elevation-card-rest hover:shadow-elevation-card-hover relative isolate flex w-full flex-col rounded-lg transition-shadow",
        selected && "bg-ui-bg-highlight",
      )}
    >
      <div className="flex flex-1 flex-col gap-y-4 p-4">
        <div className="flex min-w-0 items-center gap-x-2">
          {selecting && (
            <Checkbox
              className="relative z-10"
              checked={selected}
              onCheckedChange={(value) => onSelectedChange(value === true)}
              aria-label={t("chatbot.list.card.select", { name: item.name })}
            />
          )}
          {/* The link covers the card; the controls sit above it. */}
          <Link
            to={item.id}
            className="min-w-0 outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:shadow-borders-focus"
          >
            <ChatbotNameCell
              name={item.name}
              avatar={item.avatar}
              size="base"
              className="[&_p]:font-medium"
            />
          </Link>
          {config && <ChatbotTypeBadge config={config} size="xsmall" clamp />}
          <div className="relative z-10 ml-auto">
            <ChatbotActions item={item} />
          </div>
        </div>
        <p className="flex items-baseline gap-x-1.5">
          {conversations === undefined ? (
            <span className="text-ui-fg-muted text-2xl">-</span>
          ) : (
            <span className="text-ui-fg-base text-2xl font-medium tabular-nums">
              {conversations.toLocaleString(i18n.language)}
            </span>
          )}
          <Text as="span" size="small" className="text-ui-fg-subtle">
            {t("chatbot.list.card.conversations", {
              count: conversations ?? 0,
            })}
          </Text>
        </p>
        <ChatbotCardChannels accounts={item.accounts ?? []} />
      </div>
      <footer className="border-ui-border-base flex items-center justify-between gap-x-2 border-t px-4 py-3">
        <div className="relative z-10">
          <ChatbotActiveSwitch item={item} />
        </div>
        <Text size="small" className="text-ui-fg-subtle truncate">
          {/* Null until the first edit; then the card says when it was made. */}
          {item.updatedAt
            ? t("chatbot.list.card.updatedAt", {
                date: getFullDate(item.updatedAt),
              })
            : t("chatbot.list.card.createdAt", {
                date: getFullDate(item.createdAt),
              })}
        </Text>
      </footer>
    </article>
  );
};
