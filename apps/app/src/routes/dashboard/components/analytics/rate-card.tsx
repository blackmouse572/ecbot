import { Dither } from "@/components/common/dither/dither";
import { SubtleNumber } from "@/components/common/subtle-number/subtle-number";
import { useElementWidth } from "@/hooks/use-element-width";
import { Skeleton, Text } from "@medusajs/ui";
import { useRef, type FC } from "react";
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
 * ring's colour dithered in from the right edge. */
export const RateCard: FC<Props> = ({
  label,
  tone,
  value,
  format,
  hint,
  isLoading,
}) => {
  const space = useRef<HTMLDivElement>(null);
  const width = useElementWidth(space);

  return (
    <div
      data-rate-card
      className="bg-ui-bg-base shadow-elevation-card-rest flex items-center gap-x-3 overflow-hidden rounded-lg py-3 pl-4"
    >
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
      {/* The dither fills the space right of the text and fades out at its
        left edge, so it never runs under the label. Twice the card's height,
        centred, keeps it dense from top to bottom. */}
      <div
        ref={space}
        className="relative -my-3 min-w-0 flex-1 self-stretch overflow-hidden"
      >
        {width > 0 && (
          <Dither tone={tone} origin="right" width={width} height={140} />
        )}
      </div>
    </div>
  );
};
