import {
  useToggleChatbotActivate,
  type ChatbotGetDetailResponseDto,
} from "@/hooks/api";
import { useDate } from "@/hooks/use-date";
import { ChatbotActions } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-actions";
import { ChatbotNameCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-name-cell";
import { ChatbotTypeCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-type-cell";
import { useUISound } from "@/modules/sound";
import { Container, Label, Switch, Text } from "@medusajs/ui";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChatbotSectionEditButton } from "../chatbot-section-edit-button";

type ChatbotGeneralSectionProps = {
  item: ChatbotGetDetailResponseDto;
  /** The page's tab list, under the title. */
  children?: ReactNode;
};

/** The page title card: who the agent is, whether it runs, the page tabs. */
export const ChatbotGeneralSection = ({
  item,
  children,
}: ChatbotGeneralSectionProps) => {
  const { t } = useTranslation();
  const { getFullDate } = useDate();
  const toggle = useToggleChatbotActivate();
  const playSound = useUISound();
  // Only an active agent runs; an archived one is not running either, so the
  // switch reads OFF for it instead of ON (#AGT-C15).
  const isOn = item.status === "active";
  const switchId = `chatbot-active-${item.id}`;

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between gap-x-4 px-6 py-4">
        <div className="flex min-w-0 flex-col gap-y-1">
          <div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:flex-wrap sm:items-center">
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
          <Text size="small" className="text-ui-fg-subtle">
            {t("chatbot.details.general.summary", {
              count: item.accounts?.length ?? 0,
            })}
            {/* Null until the first edit; never show it as 1970. */}
            {item.updatedAt &&
              ` · ${t("chatbot.details.general.updatedAt", {
                date: getFullDate(new Date(item.updatedAt)),
              })}`}
          </Text>
        </div>
        <div className="flex shrink-0 items-center gap-x-2">
          {/* Labelled so the switch says what it turns on (DESIGN.md S9). */}
          <Switch
            id={switchId}
            checked={isOn}
            disabled={toggle.isPending}
            onCheckedChange={() =>
              toggle.mutate(
                { id: item.id, active: !isOn },
                { onSuccess: () => !isOn && playSound("toggle-on") },
              )
            }
          />
          {/* Says the state the switch is in, so an off agent never reads as active. */}
          <Label htmlFor={switchId} size="small" className="mr-2">
            {t(
              isOn
                ? "chatbot.list.columns.statusOptions.active"
                : "chatbot.list.columns.statusOptions.inactive",
            )}
          </Label>
          <ChatbotSectionEditButton to="edit" />
          <ChatbotActions item={item} showEdit={false} />
        </div>
      </div>
      {children && <div className="px-6 py-3">{children}</div>}
    </Container>
  );
};
