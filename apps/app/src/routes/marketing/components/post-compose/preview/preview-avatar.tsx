import { clx } from "@medusajs/ui";
import type { FC } from "react";

/** The account's first letter in a round badge, as a feed shows a Page with no photo here. */
export const PreviewAvatar: FC<{ name: string; className?: string }> = ({
  name,
  className,
}) => (
  <span
    aria-hidden
    className={clx(
      "bg-ui-tag-orange-bg text-ui-tag-orange-text txt-compact-small-plus flex size-10 shrink-0 items-center justify-center rounded-full",
      className,
    )}
  >
    {name
      .replace(/^[@\s]+/, "")
      .charAt(0)
      .toUpperCase() || "?"}
  </span>
);
