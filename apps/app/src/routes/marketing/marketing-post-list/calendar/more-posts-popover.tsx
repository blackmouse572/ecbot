import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { clx } from "@medusajs/ui";
import { Popover as RadixPopover } from "radix-ui";
import type { FC } from "react";
import { CalendarPost } from "./calendar-post";

type Props = {
  posts: MarketingPostGetResponseDto[];
  /** "+3" in a Tuần slot, "+3 bài nữa" in a Tháng day. */
  label: string;
  /** Names the list for screen readers: the day, or the day and hour. */
  title: string;
  className?: string;
};

/**
 * The posts that did not fit in a slot or a day. However many there are,
 * the list scrolls inside the popover and each one opens its Xem nhanh.
 */
export const MorePostsPopover: FC<Props> = ({
  posts,
  label,
  title,
  className,
}) => (
  <RadixPopover.Root>
    <RadixPopover.Trigger
      className={clx(
        "txt-compact-xsmall-plus text-ui-fg-subtle hover:bg-ui-bg-base-hover hover:text-ui-fg-base rounded-md px-1.5 py-0.5 text-left tabular-nums outline-none transition-colors duration-150 ease-out focus-visible:shadow-borders-focus",
        className,
      )}
    >
      {label}
    </RadixPopover.Trigger>
    <RadixPopover.Portal>
      <RadixPopover.Content
        align="start"
        sideOffset={4}
        collisionPadding={12}
        aria-label={title}
        className="bg-ui-bg-base shadow-elevation-flyout data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 z-50 flex w-64 flex-col overflow-hidden rounded-lg ease-out outline-none duration-150"
      >
        <span className="txt-compact-xsmall-plus text-ui-fg-subtle px-3 pt-2.5 pb-1">
          {title}
        </span>
        {/* The scroller pads its cards so their borders are not cut (DESIGN.md §5). */}
        <div className="flex max-h-72 flex-col gap-y-1 overflow-y-auto px-2 pt-1 pb-2">
          {posts.map((post) => (
            <CalendarPost
              key={post.id}
              post={post}
              size="compact"
              draggable={false}
            />
          ))}
        </div>
      </RadixPopover.Content>
    </RadixPopover.Portal>
  </RadixPopover.Root>
);
