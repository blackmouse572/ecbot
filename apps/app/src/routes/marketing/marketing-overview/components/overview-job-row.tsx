import { useWriteOccasionPost } from "@/hooks/api/marketing-profile";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { Button, Text, clx, toast } from "@medusajs/ui";
import { Can } from "@repo/auth";
import { IconAvatar } from "@repo/ui/common-components";
import { IconConfetti, IconFileText } from "@tabler/icons-react";
import { parseISO } from "date-fns";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { StageIcon } from "../../components/stage-icon";
import { STAGE_ICON_CLASS, TODO_STAGE } from "../../constants";
import type { OverviewJob } from "../../types";

type Props = { job: OverviewJob; index: number };

const TILE = "flex size-full items-center justify-center [&>svg]:size-4";

/** One job: its number, what to do and why, and the one button for it. */
export const OverviewJobRow: FC<Props> = ({ job, index }) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const { formatDate } = useDate();
  const { workspaceSlug } = useWorkspaceParams();
  const write = useWriteOccasionPost(workspaceSlug);
  const first = index === 0;
  const variant = first ? "primary" : "secondary";
  const day = (date: string) => formatDate(parseISO(date), "dd/MM");

  const handleWrite = async (name: string, date: string) => {
    try {
      await write.mutateAsync({ name, date });
      toast.success(t("marketing.occasions.written"));
    } catch (error) {
      toast.error(
        readApiError(error).message ?? t("marketing.occasions.writeError"),
      );
    }
  };

  let icon: ReactNode;
  let title: string;
  let hint: string;
  let action: ReactNode;
  if (job.kind === "send") {
    icon = <StageIcon stage={TODO_STAGE[job.key]} />;
    title = t(`marketing.overview.todos.${job.key}.title`, {
      count: job.count,
      value: f.number(job.count),
    });
    hint = t("marketing.overview.jobs.sendHint");
    action = (
      <Button size="small" variant={variant} asChild>
        <Link to={`send/${job.key}`}>
          {t(`marketing.send.preset.${job.key}.action`)}
        </Link>
      </Button>
    );
  } else if (job.kind === "review") {
    icon = (
      <IconAvatar size="large">
        <div className={clx(TILE, STAGE_ICON_CLASS.purple)}>
          <IconFileText />
        </div>
      </IconAvatar>
    );
    title = t("marketing.overview.jobs.review", { count: job.count });
    hint = job.occasion
      ? t("marketing.overview.jobs.reviewFor", {
          name: job.occasion.name,
          date: day(job.occasion.date),
        })
      : t("marketing.overview.jobs.reviewHint");
    action = (
      <Button size="small" variant={variant} asChild>
        <Link to="posts?view=list&tab=SUGGESTED">
          {t("marketing.overview.jobs.reviewAction", { count: job.count })}
        </Link>
      </Button>
    );
  } else {
    icon = (
      <IconAvatar size="large">
        <div className={clx(TILE, STAGE_ICON_CLASS.orange)}>
          <IconConfetti />
        </div>
      </IconAvatar>
    );
    title = t("marketing.overview.jobs.occasion", {
      name: job.name,
      date: day(job.date),
    });
    hint = t("marketing.overview.jobs.occasionHint");
    action = (
      <Button
        size="small"
        variant={variant}
        isLoading={write.isPending}
        onClick={() => handleWrite(job.name, job.date)}
      >
        {t("marketing.occasions.write")}
      </Button>
    );
  }

  return (
    <li
      data-testid="overview-job"
      className="flex items-center gap-x-4 py-4 max-sm:flex-wrap max-sm:gap-y-3"
    >
      <span
        aria-hidden
        className={clx(
          "txt-compact-xsmall-plus flex size-6 shrink-0 items-center justify-center rounded-full tabular-nums",
          first
            ? "bg-ui-fg-base text-ui-fg-on-inverted"
            : "bg-ui-bg-component text-ui-fg-subtle",
        )}
      >
        {index + 1}
      </span>
      {icon}
      <div className="flex min-w-0 flex-1 flex-col gap-y-0.5">
        <Text size="small" weight="plus" leading="compact">
          {title}
        </Text>
        <Text size="small" leading="compact" className="text-ui-fg-subtle">
          {hint}
        </Text>
      </div>
      <Can I="create" a="MARKETING">
        <div className="shrink-0 max-sm:basis-full max-sm:pl-[88px]">
          {action}
        </div>
      </Can>
    </li>
  );
};
