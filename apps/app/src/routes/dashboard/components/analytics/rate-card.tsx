import { Dither } from "@/components/common/dither/dither";
import { SubtleNumber } from "@/components/common/subtle-number/subtle-number";
import { Skeleton, Text } from "@medusajs/ui";
import type { FC } from "react";
import { RateRing } from "./rate-ring";

export type RateTone = "blue" | "green" | "orange";

const RING: Record<RateTone, string> = {
  blue: "text-ui-tag-blue-icon",
  green: "text-ui-tag-green-icon",
  orange: "text-ui-tag-orange-icon",
};

type Props = {
  label: string;
  tone: RateTone;
  value?: number;
  format: (value: number) => string;
  /** Last period's value, in words. */
  hint: string;
  isLoading: boolean;
};

/** A rate in "Kết quả": its ring, the number, and last period's, with the
 * ring's colour dithered in from the middle of the right edge. */
export const RateCard: FC<Props> = ({
  label,
  tone,
  value,
  format,
  hint,
  isLoading,
}) => (
  <div
    data-rate-card
    className="bg-ui-bg-base shadow-elevation-card-rest relative isolate flex items-center gap-x-3 rounded-lg px-4 py-3"
  >
    <Dither tone={tone} cy="50%" rx={130} ry={60} />
    {isLoading || value === undefined ? (
      <>
        <Skeleton className="size-9 rounded-full" />
        <div className="flex flex-col gap-y-1.5">
          <Skeleton className="h-5 w-12" />
          <Skeleton className="h-3 w-24" />
        </div>
      </>
    ) : (
      <div className="animate-reveal flex items-center gap-x-3">
        <RateRing percent={value} className={RING[tone]} />
        <div className="flex min-w-0 flex-col">
          <SubtleNumber
            value={value}
            format={format}
            className="txt-compact-xlarge-plus text-ui-fg-base"
          />
          <Text size="small" leading="compact" className="text-ui-fg-subtle">
            {label}
          </Text>
          <Text
            size="xsmall"
            leading="compact"
            className="text-ui-fg-muted tabular-nums"
          >
            {hint}
          </Text>
        </div>
      </div>
    )}
  </div>
);
