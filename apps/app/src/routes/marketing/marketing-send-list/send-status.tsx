import type { MarketingSendListResponseDto } from "@/hooks/api/marketing-sends";
import { StatusBadge } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { MARKETING_SEND_STATE_COLOR } from "../constants";
import { sendState } from "../utils";
import { SendActiveSwitch } from "./send-active-switch";

type Props = {
  send: MarketingSendListResponseDto;
  /** The phone card puts the words before the switch. */
  switchClassName?: string;
};

/**
 * An auto-send's Đang chạy / Đã dừng switch, or a one-off send's state:
 * Đang gửi, Đã gửi xong, Lỗi N tin.
 */
export const SendStatus: FC<Props> = ({ send, switchClassName }) => {
  const { t } = useTranslation();

  if (send.mode === "AUTO") {
    return <SendActiveSwitch send={send} className={switchClassName} />;
  }

  const state = sendState(send);

  return (
    <StatusBadge
      color={MARKETING_SEND_STATE_COLOR[state]}
      className="whitespace-nowrap"
    >
      {t(`marketing.sends.state.${state}`, { count: send.stats.failed })}
    </StatusBadge>
  );
};
