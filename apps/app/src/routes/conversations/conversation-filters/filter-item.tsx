import { Text, clx } from "@medusajs/ui";
import type { FC, ReactNode } from "react";

type FilterItemProps = {
  active: boolean;
  onClick: () => void;
  /** Chờ bạn here; hidden at 0. */
  count?: number;
  children: ReactNode;
};

/** One pick in the second column or the Chọn kênh sheet: the picked one lifts
 * off the grey ground, and tapping it again clears it. */
export const FilterItem: FC<FilterItemProps> = ({
  active,
  onClick,
  count,
  children,
}) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={clx(
      "transition-fg flex w-full items-center gap-x-2 rounded-md px-2 py-1.5 text-left outline-none",
      "focus-visible:shadow-borders-focus",
      active
        ? "bg-ui-bg-base shadow-elevation-card-rest text-ui-fg-base"
        : "text-ui-fg-subtle hover:bg-ui-bg-subtle-hover",
    )}
  >
    <span className="flex min-w-0 flex-1 items-center gap-x-2">{children}</span>
    {!!count && (
      <Text
        size="xsmall"
        leading="compact"
        className="text-ui-fg-muted shrink-0 tabular-nums"
      >
        {count}
      </Text>
    )}
  </button>
);
