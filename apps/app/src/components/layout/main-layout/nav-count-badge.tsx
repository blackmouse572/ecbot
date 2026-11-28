import { Badge, Tooltip } from "@medusajs/ui";
import type { ComponentProps, FC } from "react";

type NavCountBadgeProps = {
  count: number;
  color: ComponentProps<typeof Badge>["color"];
  /** What the number counts; shown on hover and read by screen readers. */
  tooltip: string;
};

/** A sidebar count that says what it counts when the pointer rests on it. */
export const NavCountBadge: FC<NavCountBadgeProps> = ({
  count,
  color,
  tooltip,
}) => {
  if (!count) return null;

  return (
    // Above the badge, so it stays clear of the page hint beside the link.
    <Tooltip content={tooltip} side="top">
      <Badge size="2xsmall" color={color} aria-label={`${count}, ${tooltip}`}>
        {count}
      </Badge>
    </Tooltip>
  );
};
