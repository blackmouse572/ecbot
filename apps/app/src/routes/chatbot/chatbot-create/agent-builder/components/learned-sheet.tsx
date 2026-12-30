import {
  readAnswer,
  summarizeAnswer,
  type AgentProfile,
  type LearnSource,
  type Question,
  type QuestionGroup,
} from "@repo/agent-blueprint";
import { Badge, Heading, StatusBadge, Text, clx } from "@medusajs/ui";
import { ENTER_LIFT_180 } from "@/libs/motion";
import { IconPencil } from "@tabler/icons-react";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { LearnSourceTag } from "./learn-source-tag";

type Props = {
  profile: AgentProfile;
  groups: QuestionGroup[];
  /** Questions to show as known rows (answered, and not open for editing). */
  known: (question: Question) => boolean;
  /** The question waiting on the owner, shown inline in its section. */
  current: Question | null;
  /** The open row is one the owner chose to change, not a gap. */
  editing: boolean;
  renderCurrent: (question: Question) => ReactNode;
  learnSources: Record<string, LearnSource>;
  /** "Học từ Trang Mộc Skincare" */
  subtitle: string;
  left: number;
  alert: ReactNode;
  /** Text for a row whose answer reads from outside the profile (channels). */
  summaryFor?: (question: Question) => string | null;
  onEdit: (questionId: string) => void;
};

/**
 * L4: a learned draft reads as one sheet. What the agent already knows sits
 * on top as table rows grouped by section, each with where it came from;
 * the question it couldn't answer waits inline in its section.
 */
export const LearnedSheet: FC<Props> = ({
  profile,
  groups,
  known,
  current,
  editing,
  renderCurrent,
  learnSources,
  subtitle,
  left,
  alert,
  summaryFor,
  onEdit,
}) => {
  const { t } = useTranslation();
  const title = profile.businessName
    ? t("agentBuilder.learn.sheetTitle", { name: profile.businessName })
    : t("agentBuilder.learn.sheetTitleNoName");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-x-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Heading level="h2">{title}</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {subtitle}
          </Text>
        </div>
        {left > 0 && (
          <StatusBadge color="orange" className="shrink-0">
            {t("agentBuilder.ui.unanswered", { count: left })}
          </StatusBadge>
        )}
      </div>
      {alert}
      {groups.map((group) => {
        const rows = group.questions.filter(
          (q) => known(q) || q.id === current?.id,
        );
        if (!rows.length) return null;
        return (
          <section
            key={group.id}
            aria-label={t(group.titleKey)}
            className={clx(
              "bg-ui-bg-base shadow-borders-base overflow-hidden rounded-lg",
              ENTER_LIFT_180,
            )}
          >
            <div className="border-ui-border-base border-b px-4 py-3">
              <Text size="small" weight="plus">
                {t(group.titleKey)}
              </Text>
            </div>
            <div className="divide-ui-border-base divide-y">
              {rows.map((question) =>
                question.id === current?.id ? (
                  <div
                    key={question.id}
                    className={clx(
                      "flex flex-col gap-2 border-l-2 py-3 pr-4 pl-[14px]",
                      editing
                        ? "border-ui-border-interactive bg-ui-bg-subtle"
                        : "border-ui-tag-orange-border bg-ui-tag-orange-bg/40",
                    )}
                  >
                    <div className="flex items-start justify-between gap-x-3">
                      <Text size="xsmall" className="text-ui-fg-subtle">
                        {t(question.labelKey)}
                      </Text>
                      {!editing && (
                        <Text
                          size="xsmall"
                          weight="plus"
                          className="text-ui-tag-orange-text shrink-0"
                        >
                          {t("agentBuilder.learn.needsYou")}
                        </Text>
                      )}
                    </div>
                    {renderCurrent(question)}
                  </div>
                ) : (
                  <KnownRow
                    key={question.id}
                    question={question}
                    summary={
                      summaryFor?.(question) ??
                      summarizeAnswer(
                        question,
                        readAnswer(profile, question.path),
                        t,
                      )
                    }
                    source={learnSources[question.id]}
                    onEdit={() => onEdit(question.id)}
                  />
                ),
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};

const KnownRow: FC<{
  question: Question;
  summary: string;
  source?: LearnSource;
  onEdit: () => void;
}> = ({ question, summary, source, onEdit }) => {
  const { t } = useTranslation();
  const label = t(question.labelKey);
  const value = summary || t("agentBuilder.ui.skipped");
  return (
    <div className="flex items-start justify-between gap-x-3 px-4 py-3">
      <button
        type="button"
        onClick={onEdit}
        // Keeps the answer in the name screen readers announce.
        aria-label={`${t("agentBuilder.learn.editRow", { label })}: ${value}`}
        className="group hover:bg-ui-bg-base-hover focus-visible:shadow-borders-focus -m-1 flex min-w-0 flex-1 flex-col gap-1 rounded-md p-1 text-left outline-none transition-colors duration-150 ease-out"
      >
        <Text size="xsmall" className="text-ui-fg-subtle">
          {label}
        </Text>
        <span className="flex items-start gap-2">
          <Text size="small" className="min-w-0 break-words">
            {value}
          </Text>
          <IconPencil
            size={14}
            className="text-ui-fg-muted mt-0.5 shrink-0 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        </span>
      </button>
      <div className="shrink-0">
        {source ? (
          <LearnSourceTag source={source} />
        ) : (
          // The name is the one answer typed on the picker; other rows
          // without a quote carry no tag rather than a made-up source.
          question.id === "agentName" && (
            <Badge size="2xsmall" rounded="full">
              {t("agentBuilder.learn.youPicked")}
            </Badge>
          )
        )}
      </div>
    </div>
  );
};
