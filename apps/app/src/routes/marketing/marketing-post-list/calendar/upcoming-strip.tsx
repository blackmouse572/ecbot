import { useMarketingPosts } from "@/hooks/api/marketing-posts";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { UPCOMING_POSTS } from "./constants";
import { PostLogos } from "./post-logos";
import { PostQuickLook } from "./post-quick-look";
import { dayKey, postDate, postTitle } from "./utils";

/**
 * Sắp đăng: the next posts going out, whatever week is on screen. Hidden
 * when nothing is waiting.
 */
export const UpcomingStrip: FC = () => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();
  const { workspaceSlug } = useWorkspaceParams();
  const { posts } = useMarketingPosts(workspaceSlug, {
    perPage: UPCOMING_POSTS,
    status: "SCHEDULED",
    orderBy: "scheduledAt",
    orderDirection: "ASC",
    scheduledAt: JSON.stringify({ $gte: dayKey(new Date()) }),
  });
  const next = posts.filter(
    (post) => (postDate(post)?.getTime() ?? 0) > Date.now(),
  );
  if (!next.length) return null;

  return (
    <section className="flex flex-col gap-y-2 px-6 py-4">
      <Text size="small" weight="plus" className="text-ui-fg-subtle">
        {t("marketing.posts.calendar.upcoming")}
      </Text>
      {/* The scroller pads its cards so their borders are not cut (DESIGN.md §5). */}
      <div className="-m-1 flex snap-x gap-x-2 overflow-x-auto scroll-p-1 p-1 md:grid md:grid-cols-4 md:overflow-visible">
        {next.map((post) => (
          <PostQuickLook key={post.id} post={post}>
            <button
              type="button"
              className="bg-ui-bg-base shadow-elevation-card-rest hover:bg-ui-bg-base-hover flex w-56 shrink-0 snap-start flex-col gap-y-1 rounded-lg px-3 py-2.5 text-left outline-none transition-colors duration-150 ease-out focus-visible:shadow-borders-focus md:w-auto md:min-w-0"
            >
              <span className="flex items-center gap-x-2">
                <span className="txt-compact-xsmall-plus text-ui-fg-interactive tabular-nums">
                  {getShortDate(post.scheduledAt)}
                </span>
                <PostLogos post={post} className="ml-auto" />
              </span>
              <span className="txt-compact-small text-ui-fg-base line-clamp-2 break-words">
                {postTitle(post.text)}
              </span>
            </button>
          </PostQuickLook>
        ))}
      </div>
    </section>
  );
};
