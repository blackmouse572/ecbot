import { Container, Text, clx } from "@medusajs/ui";
import type { FC, ReactNode } from "react";

/** A count below this last period swings too much for its change to mean anything. */
const MIN_PREVIOUS_COUNT = 5;

type StatCardProps = {
  label: string;
  current?: number;
  previous?: number;
  /** Formats the value, e.g. as a percent or a compact number. */
  format: (value: number) => string;
  /**
   * Words the change against `previous` from the signed difference, e.g.
   * "+17 so với tuần trước" or "+4,2 điểm". Without it no change shows.
   */
  formatChange?: (diff: number) => string;
  /**
   * The value is a rate, so the change is in percentage points (one decimal)
   * and shows at any previous value. A count's change hides when last period
   * had under 5.
   */
  rate?: boolean;
  /** A line under the value, e.g. an all-time total or what is missing. */
  hint?: ReactNode;
  /** A fall is good news (a handoff rate); colours the change the other way. */
  lowerIsBetter?: boolean;
  isLoading?: boolean;
};

/** One number for the period and its change against the period before. */
export const StatCard: FC<StatCardProps> = ({
  label,
  current,
  previous,
  format,
  formatChange,
  rate,
  hint,
  lowerIsBetter,
  isLoading,
}) => {
  const ready = !isLoading && current !== undefined;
  const diff =
    ready &&
    formatChange &&
    previous !== undefined &&
    (rate || previous >= MIN_PREVIOUS_COUNT)
      ? Math.round((current - previous) * (rate ? 10 : 1)) / (rate ? 10 : 1)
      : null;
  const good = diff !== null && (lowerIsBetter ? diff < 0 : diff > 0);
  const bad = diff !== null && (lowerIsBetter ? diff > 0 : diff < 0);

  return (
    <Container className="flex flex-col gap-y-1 px-4 py-3">
      <Text size="small" className="text-ui-fg-subtle">
        {label}
      </Text>
      <Text size="xlarge" weight="plus" className="tabular-nums">
        {ready ? format(current) : "–"}
      </Text>
      {diff !== null && formatChange && (
        <Text
          size="xsmall"
          className={clx(
            "tabular-nums",
            good && "text-ui-tag-green-text",
            bad && "text-ui-tag-red-text",
            diff === 0 && "text-ui-fg-muted",
          )}
        >
          {formatChange(diff)}
        </Text>
      )}
      {hint && ready && (
        <Text size="xsmall" className="text-ui-fg-muted tabular-nums">
          {hint}
        </Text>
      )}
    </Container>
  );
};
