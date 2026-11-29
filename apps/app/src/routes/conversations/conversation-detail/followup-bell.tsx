import { BellAlert } from "@medusajs/icons";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { formatCountdown, formatDayTime } from "@/utils/formatters";

interface Props {
  scheduledAt: string;
  onClick: () => void;
}

/**
 * A bell beside the time of a message that set up a reminder. Hovering
 * reveals when it goes out; clicking shows the reminder in the side panel.
 * Only clip-path, opacity and transform move, so the time row never shifts.
 */
export const FollowupBell: FC<Props> = ({ scheduledAt, onClick }) => {
  const { t, i18n } = useTranslation();
  const when = [
    formatDayTime(scheduledAt, i18n.language),
    formatCountdown(scheduledAt, i18n.language),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("conversations.customer.panel.followups.bell", { when })}
      className="group/bell focus-visible:shadow-borders-focus relative inline-flex size-5 shrink-0 rounded-full outline-none transition-transform duration-150 ease-out active:scale-[0.97]"
    >
      <span
        aria-hidden
        className="bg-ui-tag-orange-bg border-ui-tag-orange-border text-ui-tag-orange-text txt-compact-xsmall-plus absolute left-0 top-0 z-10 flex h-5 items-center gap-x-1 whitespace-nowrap rounded-full border pl-[2px] pr-2 transition-[clip-path] duration-150 ease-out [clip-path:inset(0_calc(100%-20px)_0_0_round_999px)] group-hover/bell:delay-[80ms] group-hover/bell:duration-200 group-hover/bell:[clip-path:inset(0_0_0_0_round_999px)] group-focus-visible/bell:[clip-path:inset(0_0_0_0_round_999px)] motion-reduce:transition-none"
      >
        <BellAlert className="size-3.5 shrink-0" />
        <span className="-translate-x-1 opacity-0 transition-[opacity,transform] duration-150 ease-out group-hover/bell:translate-x-0 group-hover/bell:opacity-100 group-hover/bell:delay-100 group-hover/bell:duration-200 group-focus-visible/bell:translate-x-0 group-focus-visible/bell:opacity-100 motion-reduce:translate-x-0">
          {when}
        </span>
      </span>
    </button>
  );
};
