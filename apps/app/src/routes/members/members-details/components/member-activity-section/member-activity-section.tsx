import { useWorkspaceActivities } from "@/hooks/api/workspace-activities";
import { ActivityItemDefault } from "@/routes/activity/activity-list/components/activity-item/activity-item-default";
import { Container, Divider, Heading, Text } from "@medusajs/ui";
import { LoadMoreDivider } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

const PAGE_SIZE = 10;

type MemberActivitySectionProps = { userId: string };

/** What this member did in the workspace, newest first. */
export const MemberActivitySection: FC<MemberActivitySectionProps> = ({
  userId,
}) => {
  const { t } = useTranslation();
  const {
    activities,
    isLoading,
    isError,
    error,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useWorkspaceActivities({ by: userId, perPage: PAGE_SIZE });

  if (isError) throw error;

  const isEmpty = !isLoading && !activities?.length;

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">{t("activities.title")}</Heading>
      </div>
      {isEmpty ? (
        <Text size="small" className="text-ui-fg-subtle px-6 py-4">
          {t("activities.list.noRecordsMessage")}
        </Text>
      ) : (
        <div className="relative px-8 py-6">
          <Divider
            orientation="vertical"
            className="absolute left-12 top-6 z-0 h-[calc(100%-3rem)]"
          />
          <div className="relative space-y-8">
            {activities?.map((item) => (
              <ActivityItemDefault key={item.id} item={item} />
            ))}
            {hasNextPage && (
              <LoadMoreDivider
                onClick={() => fetchNextPage()}
                hasNextPage={hasNextPage}
                isFetchingNextPage={isFetchingNextPage}
              >
                {t("general.loadMore")}
              </LoadMoreDivider>
            )}
          </div>
        </div>
      )}
    </Container>
  );
};
