import { useChatbots } from "@/hooks/api/chatbot";
import { useFollowups } from "@/hooks/api/followups";
import { Button, Skeleton, Text, clx } from "@medusajs/ui";
import { NoRecords } from "@repo/ui/common-components";
import { IconCalendarTime } from "@tabler/icons-react";
import { differenceInCalendarDays } from "date-fns";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { FOLLOWUP_CONSTANTS } from "../../constants";
import type { FollowupTab } from "../../types";
import { FollowupRow } from "./followup-row";

// A phone puts each group's rows on a card of their own (Doop 09c).
const LIST =
  "divide-y max-sm:bg-ui-bg-base max-sm:shadow-elevation-card-rest max-sm:rounded-lg";

type Group = {
  key: "today" | "later";
  rows: ReturnType<typeof useFollowups>["followups"];
};

/** The reminders of one tab. Upcoming ones split into Hôm nay and Sắp tới. */
export const FollowupsTabList: FC<{ tab: FollowupTab }> = ({ tab }) => {
  const { t } = useTranslation();
  const [perPage, setPerPage] = useState(FOLLOWUP_CONSTANTS.PAGE_SIZE);
  const { followups, count, isLoading, isError, error } = useFollowups({
    status: tab.status,
    perPage,
  });
  const upcoming = tab.key === "upcoming";
  // Which agent sends it only matters when there is more than one.
  const { count: agents } = useChatbots({ perPage: 1 });
  const showAgent = agents > 1;

  if (isError) throw error;

  if (isLoading) {
    return (
      <div
        className="flex flex-col gap-y-3 px-6 py-4"
        data-testid="followups-skeleton"
      >
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (!followups.length) {
    return (
      <NoRecords
        icon={<IconCalendarTime />}
        title={t(`followups.empty.${tab.key}.title`)}
        message={t(`followups.empty.${tab.key}.message`)}
      />
    );
  }

  // A reminder still waiting from earlier (a retry) belongs with today's.
  const today: Group["rows"] = [];
  const later: Group["rows"] = [];
  for (const item of followups) {
    const days = differenceInCalendarDays(
      new Date(item.scheduledAt),
      new Date(),
    );
    (days > 0 ? later : today).push(item);
  }

  const groups: Group[] = upcoming
    ? [
        { key: "today" as const, rows: today },
        { key: "later" as const, rows: later },
      ].filter((group) => group.rows.length)
    : [];

  return (
    <div>
      {upcoming ? (
        groups.map((group) => (
          <section key={group.key} data-testid={`group-${group.key}`}>
            <Text
              size="small"
              className="text-ui-fg-subtle max-sm:txt-compact-xsmall-plus sm:bg-ui-bg-subtle sm:border-ui-border-base px-1 pb-1.5 pt-3 sm:border-b sm:px-6 sm:py-2"
            >
              {t(`followups.groups.${group.key}`)}
            </Text>
            <ul className={LIST}>
              {group.rows.map((item) => (
                <FollowupRow
                  key={item.followupId}
                  item={item}
                  upcoming
                  showAgent={showAgent}
                />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <ul className={clx(LIST, "max-sm:mt-3")}>
          {followups.map((item) => (
            <FollowupRow
              key={item.followupId}
              item={item}
              upcoming={false}
              showAgent={showAgent}
            />
          ))}
        </ul>
      )}
      {followups.length < count && (
        <div className="sm:border-ui-border-base flex justify-center px-6 py-3 sm:border-t">
          <Button
            variant="secondary"
            size="small"
            onClick={() => setPerPage((n) => n + FOLLOWUP_CONSTANTS.PAGE_SIZE)}
          >
            {t("followups.showMore")}
          </Button>
        </div>
      )}
    </div>
  );
};
