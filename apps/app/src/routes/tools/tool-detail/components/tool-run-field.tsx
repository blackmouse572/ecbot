import { Text } from "@medusajs/ui";
import type { FC, ReactNode } from "react";

/** One label and value row in a run's details. */
export const ToolRunField: FC<{ label: string; children: ReactNode }> = ({
  label,
  children,
}) => (
  <div className="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-x-4">
    <Text size="small" className="text-ui-fg-subtle" asChild>
      <dt>{label}</dt>
    </Text>
    <Text size="small" asChild>
      <dd>{children}</dd>
    </Text>
  </div>
);
