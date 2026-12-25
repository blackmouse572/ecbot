import { useMarketingOccasions } from "@/hooks/api/marketing-profile";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Heading, IconButton, Skeleton, Text } from "@medusajs/ui";
import { IconConfetti, IconPlus, IconX } from "@tabler/icons-react";
import { useSetAtom } from "jotai";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { OccasionRow } from "./occasion-row";
import { occasionsRailAtom } from "./state";

/**
 * Dịp sắp tới beside the calendar: holidays and the shop's own dates in the
 * next 30 days, so a post goes up before the day. Closable; it stays closed.
 */
export const OccasionsRail: FC = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const [searchParams] = useSearchParams();
  const setOpen = useSetAtom(occasionsRailAtom);
  const { occasions, isLoading, isError, error } =
    useMarketingOccasions(workspaceSlug);
  const now = new Date();

  if (isError) throw error;

  return (
    <aside
      aria-label={t("marketing.occasions.title")}
      className="border-ui-border-base flex w-72 shrink-0 flex-col border-l"
    >
      <div className="border-ui-border-base flex items-center gap-x-2 border-b px-4 py-2.5">
        <IconConfetti className="text-ui-tag-orange-icon size-4" />
        <Heading level="h3">{t("marketing.occasions.title")}</Heading>
        <Text size="xsmall" className="text-ui-fg-muted">
          {t("marketing.occasions.range")}
        </Text>
        <IconButton
          size="small"
          variant="transparent"
          className="ml-auto"
          aria-label={t("marketing.occasions.close")}
          onClick={() => setOpen(false)}
        >
          <IconX className="size-4" />
        </IconButton>
      </div>
      <div className="h-[min(640px,calc(100dvh-320px))] min-h-80 overflow-y-auto">
        {isLoading ? (
          <div className="flex flex-col gap-y-3 p-4">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : (
          <ul className="divide-ui-border-base flex flex-col divide-y">
            {occasions.map((occasion) => (
              <OccasionRow
                key={`${occasion.date}-${occasion.name}`}
                occasion={occasion}
                now={now}
              />
            ))}
            {!occasions.length && (
              <li className="px-4 py-3">
                <Text size="small" className="text-ui-fg-muted">
                  {t("marketing.occasions.empty")}
                </Text>
              </li>
            )}
          </ul>
        )}
        <Link
          to={{ pathname: "profile/dates", search: searchParams.toString() }}
          state={{ restore_params: searchParams.toString() }}
          className="txt-compact-small text-ui-fg-subtle hover:text-ui-fg-base flex items-center gap-x-2 px-4 py-3 outline-none focus-visible:shadow-borders-focus"
        >
          <IconPlus className="size-4" />
          {t("marketing.occasions.add")}
        </Link>
      </div>
    </aside>
  );
};
