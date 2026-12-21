import { StatusBadge } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  /** Milliseconds left to reply. */
  left: number;
  warnBelow: number;
}

const mmss = (ms: number) => {
  const s = Math.ceil(ms / 1_000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Under the reply box: KakaoTalk's one reply, and the time left for it. */
export const KakaoReplyBadge: FC<Props> = ({ left, warnBelow }) => {
  const { t } = useTranslation();

  return (
    <StatusBadge
      color={left <= warnBelow ? "orange" : "blue"}
      className="tabular-nums"
    >
      {t("conversations.composer.kakaoTimeLeft", { time: mmss(left) })}
    </StatusBadge>
  );
};
