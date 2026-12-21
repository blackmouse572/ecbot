import { clx } from "@medusajs/ui";
import { type FC, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  /** When the reply can no longer go out (epoch ms). */
  deadline: number;
}

const LAST_MINUTE_MS = 60_000;

/** Above the reply box: how long is left to answer the customer's last
 *  KakaoTalk message, as m:ss, ticking every second. Gone at zero. */
export const ReplyCountdown: FC<Props> = ({ deadline }) => {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);

  const left = deadline - now;
  if (left <= 0) return null;

  const seconds = Math.ceil(left / 1_000);
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <p
      className={clx(
        "txt-compact-small px-3 py-2 tabular-nums",
        left <= LAST_MINUTE_MS ? "text-ui-fg-error" : "text-ui-fg-subtle",
      )}
    >
      {t("conversations.composer.kakaoTimeLeft", { time })}
    </p>
  );
};
