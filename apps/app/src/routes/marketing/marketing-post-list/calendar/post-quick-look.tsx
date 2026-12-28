import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { useMediaQuery } from "@/hooks/use-media-query";
import { Popover as RadixPopover, Slot } from "radix-ui";
import { Drawer } from "vaul";
import { useState, type FC, type ReactElement } from "react";
import { PHONE_QUERY } from "./constants";
import { PostQuickLookBody } from "./post-quick-look-body";
import { postTitle } from "./utils";

type Props = {
  post: MarketingPostGetResponseDto;
  /** The button that opens it. */
  children: ReactElement;
};

/**
 * Xem nhanh beside the post it opened from, closing with a 150 ms fade. On a
 * phone there is no room beside it, so it slides up as a Vaul bottom
 * sheet; swipe down to close.
 */
export const PostQuickLook: FC<Props> = ({ post, children }) => {
  const phone = useMediaQuery(PHONE_QUERY);
  const [open, setOpen] = useState(false);

  if (phone) {
    return (
      <>
        <Slot.Root onClick={() => setOpen(true)}>{children}</Slot.Root>
        <Drawer.Root open={open} onOpenChange={setOpen}>
          <Drawer.Portal>
            <Drawer.Overlay className="bg-ui-bg-overlay fixed inset-0 z-50" />
            <Drawer.Content
              aria-describedby={undefined}
              className="bg-ui-bg-base fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-xl outline-none"
            >
              <Drawer.Handle className="bg-ui-border-strong! mt-2 shrink-0" />
              <Drawer.Title className="sr-only">
                {postTitle(post.text)}
              </Drawer.Title>
              <div className="flex min-h-0 flex-col">
                <PostQuickLookBody post={post} />
              </div>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      </>
    );
  }

  return (
    <RadixPopover.Root>
      <RadixPopover.Trigger asChild>{children}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          align="start"
          side="right"
          sideOffset={6}
          collisionPadding={12}
          className="bg-ui-bg-base text-ui-fg-base shadow-elevation-flyout data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 z-50 flex max-h-[min(32rem,var(--radix-popover-content-available-height))] w-80 flex-col overflow-hidden rounded-lg ease-out outline-none duration-150"
        >
          <PostQuickLookBody post={post} />
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
};
