import { Text, clx } from "@medusajs/ui";
import { IconLayoutGrid } from "@tabler/icons-react";
import type { FC } from "react";

type AllLabelProps = {
  label: string;
  /** Matches the logos beside it: 18px in the column, 24px in the sheet. */
  large?: boolean;
};

/** Tất cả kênh / Tất cả agent, with a plain mark where the logos sit. */
export const AllLabel: FC<AllLabelProps> = ({ label, large = false }) => (
  <>
    <span
      aria-hidden
      className={clx(
        "text-ui-fg-muted grid shrink-0 place-items-center",
        large ? "size-6" : "size-[18px]",
      )}
    >
      <IconLayoutGrid size={large ? 16 : 14} stroke={1.75} />
    </span>
    <Text size="small" leading="compact" className="truncate">
      {label}
    </Text>
  </>
);
