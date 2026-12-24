import { Container, Skeleton, Text } from "@medusajs/ui";
import { Meter } from "@repo/ui/components";
import type { FC, ReactNode } from "react";

type Props = {
  label: string;
  /** Already formatted; undefined while loading or when there is nothing to show. */
  value?: string;
  /** Words after the number: "cuộc", "trên 19 cuộc", "giây". */
  unit?: string;
  /** A bar under the number, for a part of a whole. */
  bar?: { value: number; max: number; label: string };
  /** The line under it: the change, or last week's number in words. */
  children?: ReactNode;
  /** The numbers are on their way: a placeholder, not the "no data" dash. */
  isLoading?: boolean;
};

/** One of the agent page's 7-day numbers, said as a count with its unit. */
export const ChatbotStatCard: FC<Props> = ({
  label,
  value,
  unit,
  bar,
  children,
  isLoading,
}) => (
  <Container data-stat-card className="flex flex-col gap-y-1 px-4 py-3">
    <Text size="small" className="text-ui-fg-subtle">
      {label}
    </Text>
    <p className="flex flex-wrap items-baseline gap-x-1">
      {isLoading ? (
        <Skeleton className="h-8 w-16" />
      ) : (
        <span className="text-ui-fg-base text-2xl font-medium tabular-nums">
          {value ?? "-"}
        </span>
      )}
      {value !== undefined && unit && (
        <Text as="span" size="small" className="text-ui-fg-subtle">
          {unit}
        </Text>
      )}
    </p>
    {bar && (
      <Meter value={bar.value} max={bar.max || 1} aria-label={bar.label}>
        <Meter.Track className="h-1.5">
          <Meter.Indicator />
        </Meter.Track>
      </Meter>
    )}
    {children && (
      <Text size="xsmall" className="text-ui-fg-muted tabular-nums">
        {children}
      </Text>
    )}
  </Container>
);
