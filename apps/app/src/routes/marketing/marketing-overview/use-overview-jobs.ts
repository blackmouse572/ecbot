import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";
import { useMarketingPostCounts } from "@/hooks/api/marketing-posts";
import { useMarketingOccasions } from "@/hooks/api/marketing-profile";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { OVERVIEW_JOBS_MAX, OVERVIEW_OCCASION_DAYS } from "../constants";
import type { OverviewJob } from "../types";

/**
 * Tổng quan's to-do list, at most three jobs: the first send worth doing,
 * the Gợi ý waiting, a date coming up with no post, then the other sends.
 * `scheduled` counts the posts already set, for the done line.
 */
export const useOverviewJobs = (overview?: MarketingOverviewResponseDto) => {
  const { workspaceSlug } = useWorkspaceParams();
  const { counts, isLoading: countsLoading } =
    useMarketingPostCounts(workspaceSlug);
  const { occasions, isLoading: occasionsLoading } =
    useMarketingOccasions(workspaceSlug);
  const now = new Date();

  const sends: OverviewJob[] = (overview?.todos ?? [])
    .filter((todo) => todo.count > 0)
    .map((todo) => ({ kind: "send", key: todo.key, count: todo.count }));

  const suggested = counts?.SUGGESTED ?? 0;
  const forDate = occasions.find((o) => o.suggested > 0);
  const review: OverviewJob[] = suggested
    ? [
        {
          kind: "review",
          count: suggested,
          occasion: forDate && { name: forDate.name, date: forDate.date },
        },
      ]
    : [];

  const bare = occasions.find(
    (o) =>
      !o.posts &&
      !o.suggested &&
      differenceInCalendarDays(parseISO(o.date), now) <= OVERVIEW_OCCASION_DAYS,
  );
  const occasion: OverviewJob[] = bare
    ? [{ kind: "occasion", name: bare.name, date: bare.date }]
    : [];

  const jobs = [
    ...sends.slice(0, 1),
    ...review,
    ...occasion,
    ...sends.slice(1),
  ].slice(0, OVERVIEW_JOBS_MAX);

  return {
    jobs,
    scheduled: counts?.SCHEDULED ?? 0,
    isLoading: !overview || countsLoading || occasionsLoading,
  };
};
