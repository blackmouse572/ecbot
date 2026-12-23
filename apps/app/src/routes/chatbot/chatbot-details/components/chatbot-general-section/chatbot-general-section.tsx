import type { ChatbotGetDetailResponseDto } from "@/hooks/api";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useDate } from "@/hooks/use-date";
import { useMediaQuery } from "@/hooks/use-media-query";
import { ChatbotActions } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-actions";
import { ChatbotNameCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-name-cell";
import { ChatbotTypeCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-type-cell";
import { Container, Text } from "@medusajs/ui";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChatbotActiveSwitch } from "../../../components/chatbot-active-switch";
import { ChatbotSectionEditButton } from "../chatbot-section-edit-button";

type ChatbotGeneralSectionProps = {
  item: ChatbotGetDetailResponseDto;
  /** "Chat thử", when the chat isn't open beside the tabs (always on a phone). */
  chatButton?: ReactNode;
  /** The page's tab list, under the title. */
  children?: ReactNode;
};

/**
 * The page title card: who the agent is, whether it runs, the page tabs. On a
 * phone it stacks in three lines (Doop 02f): the name with ⋯ (Chỉnh sửa moves
 * into it), the channel count, then the switch and Chat thử.
 */
export const ChatbotGeneralSection = ({
  item,
  chatButton,
  children,
}: ChatbotGeneralSectionProps) => {
  const { t } = useTranslation();
  const { getFullDate } = useDate();
  const isPhone = useMediaQuery(PHONE_QUERY);

  const identity = (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {/* The name is the page title; the cell's avatar keeps a div here. */}
      <ChatbotNameCell
        role="heading"
        aria-level={1}
        name={item.name}
        avatar={item.avatar}
        size="large"
        className="[&_p]:font-medium"
      />
      <ChatbotTypeCell item={item} />
    </div>
  );
  const channels = t("chatbot.details.general.summary", {
    count: item.accounts?.length ?? 0,
  });
  // Tabs stay on one line and scroll sideways when they don't fit; the
  // padding keeps the active tab's shadow from being clipped.
  const tabs = children && (
    <div className="overflow-x-auto scroll-px-6 px-6 py-3 max-sm:scroll-px-4 max-sm:px-4 [&_[role=tab]]:whitespace-nowrap [&_[role=tablist]]:w-max">
      {children}
    </div>
  );

  if (isPhone) {
    return (
      <Container className="divide-y p-0">
        <div className="flex flex-col gap-y-3 px-4 py-4">
          <div className="flex items-center justify-between gap-x-2">
            {identity}
            <ChatbotActions item={item} />
          </div>
          <Text size="small" className="text-ui-fg-subtle">
            {channels}
          </Text>
          <div className="flex items-center justify-between gap-x-2">
            <ChatbotActiveSwitch item={item} />
            {chatButton}
          </div>
        </div>
        {tabs}
      </Container>
    );
  }

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between gap-x-4 px-6 py-4">
        <div className="flex min-w-0 flex-col gap-y-1">
          {identity}
          <Text size="small" className="text-ui-fg-subtle">
            {channels}
            {/* Null until the first edit; never show it as 1970. */}
            {item.updatedAt &&
              ` · ${t("chatbot.details.general.updatedAt", {
                date: getFullDate(new Date(item.updatedAt)),
              })}`}
          </Text>
        </div>
        <div className="flex shrink-0 items-center gap-x-2">
          <div className="mr-2">
            <ChatbotActiveSwitch item={item} />
          </div>
          {chatButton}
          <ChatbotSectionEditButton to="edit" />
          <ChatbotActions item={item} showEdit={false} />
        </div>
      </div>
      {tabs}
    </Container>
  );
};
