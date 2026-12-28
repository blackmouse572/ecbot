import { Container, Text } from "@medusajs/ui";
import type { FC, ReactNode } from "react";

/**
 * StatCard's look for a value that is not a number to compare, such as a
 * date or a consent state. On a phone the tiles share one card (the row
 * draws it), so each drops its own.
 */
export const StatTile: FC<{
  label: string;
  value: ReactNode;
  hint?: ReactNode;
}> = ({ label, value, hint }) => (
  <Container className="flex min-w-0 flex-1 flex-col gap-y-1 px-4 py-3 max-sm:rounded-none max-sm:px-3 max-sm:shadow-none">
    <Text size="small" className="text-ui-fg-subtle">
      {label}
    </Text>
    {/* xlarge-plus on a computer, a step down on a phone's third width. */}
    {/* Keyed by its text: when "–" turns into the real value, it fades in. */}
    <span
      key={typeof value === "string" ? value : undefined}
      className="text-ui-fg-base animate-reveal truncate text-[15px] font-medium leading-6 tabular-nums sm:text-lg sm:leading-7"
    >
      {value}
    </span>
    {hint && (
      <Text
        size="xsmall"
        className="text-ui-fg-muted truncate max-sm:whitespace-normal"
      >
        {hint}
      </Text>
    )}
  </Container>
);
