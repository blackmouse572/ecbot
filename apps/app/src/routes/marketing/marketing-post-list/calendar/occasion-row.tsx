import {
  useWriteOccasionPost,
  type MarketingOccasionResponseDto,
} from "@/hooks/api/marketing-profile";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { Button, Text, toast } from "@medusajs/ui";
import { IconSparkles } from "@tabler/icons-react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = { occasion: MarketingOccasionResponseDto; now: Date };

/**
 * One date in Dịp sắp tới: when, what, and whether a post is ready. A date
 * with nothing yet gets one button, Nhờ AI viết bài.
 */
export const OccasionRow: FC<Props> = ({ occasion, now }) => {
  const { t } = useTranslation();
  const { formatDate } = useDate();
  const { workspaceSlug } = useWorkspaceParams();
  const write = useWriteOccasionPost(workspaceSlug);
  const day = parseISO(occasion.date);
  const away = differenceInCalendarDays(day, now);

  const handleWrite = async () => {
    try {
      await write.mutateAsync({ date: occasion.date, name: occasion.name });
      toast.success(t("marketing.occasions.written"));
    } catch (error) {
      toast.error(
        readApiError(error).message ?? t("marketing.occasions.writeError"),
      );
    }
  };

  return (
    <li className="flex flex-col gap-y-1 px-4 py-3">
      <div className="flex items-center gap-x-2">
        <Text size="xsmall" className="text-ui-fg-muted tabular-nums">
          {t("marketing.occasions.when", {
            date: formatDate(day, "dd/MM"),
            away:
              away === 0
                ? t("marketing.occasions.today")
                : away === 1
                  ? t("marketing.occasions.tomorrow")
                  : t("marketing.occasions.away", { count: away }),
          })}
        </Text>
        {occasion.shop && (
          <Text size="xsmall" className="text-ui-fg-muted ml-auto">
            {t("marketing.occasions.shop")}
          </Text>
        )}
      </div>
      <Text size="small" weight="plus" className="text-ui-fg-base">
        {occasion.name}
      </Text>
      {occasion.posts > 0 ? (
        <Text size="xsmall" className="text-ui-tag-green-text">
          {t("marketing.occasions.posts", { count: occasion.posts })}
        </Text>
      ) : occasion.suggested > 0 ? (
        <Text size="xsmall" className="text-ui-tag-purple-text">
          {t("marketing.occasions.suggested", { count: occasion.suggested })}
        </Text>
      ) : (
        <>
          <Text size="xsmall" className="text-ui-tag-orange-text">
            {t("marketing.occasions.none")}
          </Text>
          <Button
            size="small"
            variant="secondary"
            className="mt-1 self-start"
            isLoading={write.isPending}
            onClick={handleWrite}
          >
            <IconSparkles className="size-4" />
            {t("marketing.occasions.write")}
          </Button>
        </>
      )}
    </li>
  );
};
