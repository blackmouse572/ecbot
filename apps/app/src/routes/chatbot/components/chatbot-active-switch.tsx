import { useToggleChatbotActivate } from "@/hooks/api";
import { useUISound } from "@/modules/sound";
import { Label, Switch } from "@medusajs/ui";
import type { ChatbotListResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = { item: Pick<ChatbotListResponseDto, "id" | "status"> };

/**
 * Turns the agent on or off at once, with no prompt: the same switch on the
 * agent page header and on each card of the agent list.
 */
export const ChatbotActiveSwitch: FC<Props> = ({ item }) => {
  const { t } = useTranslation();
  const toggle = useToggleChatbotActivate();
  const playSound = useUISound();
  // Only an active agent runs; an archived one is not running either, so the
  // switch reads OFF for it instead of ON (#AGT-C15).
  const isOn = item.status === "active";
  const switchId = `chatbot-active-${item.id}`;

  return (
    <div className="flex items-center gap-x-2">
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
      {/* Labelled so the switch says what it turns on (DESIGN.md S9), and an
          off agent never reads as active. */}
      <Label htmlFor={switchId} size="small">
        {t(
          isOn
            ? "chatbot.list.columns.statusOptions.active"
            : "chatbot.list.columns.statusOptions.inactive",
        )}
      </Label>
    </div>
  );
};
