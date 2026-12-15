import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { useDate } from "@/hooks/use-date";
import { clx } from "@medusajs/ui";
import { IconAlertTriangle, IconSparkles } from "@tabler/icons-react";
import type { FC } from "react";
import { PostLogos } from "./post-logos";
import { postDate, postTitle } from "./utils";

type Post = MarketingPostGetResponseDto;

export type CalendarPostSize = "regular" | "compact";

type Props = {
  post: Post;
  /** Tuần: time and logos over the title. Tháng: one line, first logo only. */
  size: CalendarPostSize;
  /** Picked up by a drag: raised above the grid. */
  lifted?: boolean;
  className?: string;
};

/** The bar down the card's left edge says where the post stands. */
const BAR: Record<Post["status"], string> = {
  SUGGESTED: "bg-ui-tag-purple-icon",
  DRAFT: "bg-ui-tag-neutral-icon",
  SCHEDULED: "bg-ui-tag-blue-icon",
  PUBLISHING: "bg-ui-tag-blue-icon",
  PUBLISHED: "bg-ui-tag-green-icon",
  FAILED: "bg-ui-tag-red-icon",
};

/**
 * One post on the calendar (Doop component CalendarPost). A Gợi ý is a
 * dashed purple draft; a long first line is cut with an ellipsis.
 */
export const CalendarPostCard: FC<Props> = ({
  post,
  size,
  lifted = false,
  className,
}) => {
  const { formatDate } = useDate();
  const at = postDate(post);
  const suggested = post.status === "SUGGESTED";
  const failed = post.status === "FAILED";
  const time = at ? formatDate(at, "HH:mm") : "";
  const title = postTitle(post.text);

  return (
    <div
      className={clx(
        "relative flex w-full min-w-0 overflow-hidden rounded-md pl-2.5 text-left transition-[background-color,box-shadow] duration-150 ease-out",
        size === "regular"
          ? "h-full flex-col gap-y-0.5 py-1 pr-1.5"
          : "items-center gap-x-1.5 py-0.5 pr-1.5",
        suggested
          ? "bg-ui-tag-purple-bg border-ui-tag-purple-border border border-dashed"
          : "bg-ui-bg-base shadow-borders-base hover:bg-ui-bg-base-hover",
        post.status === "PUBLISHED" && "text-ui-fg-subtle",
        lifted && "shadow-elevation-flyout scale-[1.02]",
        className,
      )}
    >
      <span
        aria-hidden
        className={clx(
          "absolute top-1 bottom-1 left-1 w-0.5 rounded-full",
          BAR[post.status],
        )}
      />
      {size === "regular" ? (
        <>
          <span className="flex min-w-0 items-center gap-x-1">
            <span className="txt-compact-xsmall text-ui-fg-subtle tabular-nums">
              {time}
            </span>
            {suggested && (
              <IconSparkles className="text-ui-tag-purple-icon size-3 shrink-0" />
            )}
            {failed && (
              <IconAlertTriangle className="text-ui-tag-red-icon size-3 shrink-0" />
            )}
            <PostLogos post={post} className="ml-auto" />
          </span>
          <span className="txt-compact-xsmall-plus text-ui-fg-base truncate">
            {title}
          </span>
        </>
      ) : (
        <>
          <span className="txt-compact-xsmall text-ui-fg-subtle shrink-0 tabular-nums">
            {time}
          </span>
          <PostLogos post={post} max={1} />
          <span className="txt-compact-xsmall-plus text-ui-fg-base min-w-0 flex-1 truncate">
            {title}
          </span>
          {failed && (
            <IconAlertTriangle className="text-ui-tag-red-icon size-3 shrink-0" />
          )}
        </>
      )}
    </div>
  );
};
