import { Dither } from "@/components/common/dither/dither";
import { Text } from "@medusajs/ui";
import { IconMessage2 } from "@tabler/icons-react";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ConversationHandoffBriefResponseDto } from "@/hooks/api/conversations";
import { useDate } from "@/hooks/use-date";

interface Props {
  brief: ConversationHandoffBriefResponseDto;
  handoffAt: string;
  /** The handoff reason already turned into words. */
  reasonLabel?: string;
}

const Row: FC<{ label: string; children: ReactNode }> = ({
  label,
  children,
}) => (
  <div className="border-ui-border-base grid grid-cols-[132px_1fr] gap-x-4 border-t px-3.5 py-2.5 first:border-t-0">
    <Text size="small" leading="compact" className="text-ui-fg-subtle">
      {label}
    </Text>
    <div className="text-ui-fg-base txt-compact-small min-w-0">{children}</div>
  </div>
);

/** What staff read at the handover point instead of the whole chat: written
 *  by the AI when the chat was handed over, refreshed as the customer keeps
 *  writing. Only the parts the AI found are shown. */
export const HandoffBriefCard: FC<Props> = ({
  brief,
  handoffAt,
  reasonLabel,
}) => {
  const { t } = useTranslation();
  const { getShortDate: time } = useDate();
  const meta = [
    t("conversations.handoffBrief.handedOver", { time: time(handoffAt) }),
    reasonLabel,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section
      className="border-ui-border-base bg-ui-bg-base shadow-borders-base my-2 overflow-hidden rounded-lg"
      aria-label={t("conversations.handoffBrief.title")}
    >
      {/* Title over the handoff line, so the dither's corner stays empty. */}
      <header className="border-ui-border-base relative isolate flex flex-col items-start gap-y-0.5 border-b px-3.5 py-2.5">
        <Dither tone="blue" rx={200} ry={56} />
        <div className="flex items-center gap-x-2">
          <IconMessage2 size={16} stroke={1.75} className="text-ui-fg-subtle" />
          <Text size="small" leading="compact" weight="plus">
            {t("conversations.handoffBrief.title")}
          </Text>
        </div>
        <Text size="xsmall" leading="compact" className="text-ui-fg-subtle">
          {meta}
        </Text>
      </header>
      <div>
        {brief.needs && (
          <Row label={t("conversations.handoffBrief.needs")}>{brief.needs}</Row>
        )}
        {brief.given && (
          <Row label={t("conversations.handoffBrief.given")}>{brief.given}</Row>
        )}
        {brief.promised && (
          <Row label={t("conversations.handoffBrief.promised")}>
            {brief.promised}
          </Row>
        )}
        {brief.unanswered.length > 0 && (
          <Row label={t("conversations.handoffBrief.unanswered")}>
            <ol className="flex flex-col gap-y-1">
              {brief.unanswered.map((question, index) => (
                <li key={question} className="flex gap-x-2">
                  <span className="text-ui-fg-muted tabular-nums">
                    {index + 1}
                  </span>
                  <span>{question}</span>
                </li>
              ))}
            </ol>
          </Row>
        )}
      </div>
      <footer className="border-ui-border-base bg-ui-bg-subtle border-t px-3.5 py-2">
        <Text size="xsmall" leading="compact" className="text-ui-fg-muted">
          {t("conversations.handoffBrief.footer", {
            time: time(brief.writtenAt),
          })}
        </Text>
      </footer>
    </section>
  );
};
