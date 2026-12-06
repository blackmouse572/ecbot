"use client";

import { clx } from "@medusajs/ui";
import { Meter as MeterPrimitive } from "@base-ui/react/meter";
import { createContext, useContext } from "react";

// A meter is not a progress bar: it shows how full a bounded, static quantity
// is right now (disk used, quota consumed), not how far a task has advanced.
// Base UI gives us the `role="meter"` + aria-valuenow wiring; everything here
// is styling and the tone ramp.

type Tone = "normal" | "warning" | "danger";

/** Share of max at which a filling meter starts to warn. */
export const DEFAULT_WARN_AT = 0.8;

/** The tone for `value` out of `max`: warns from `warnAt`, danger when full. */
export function meterTone(
  value: number,
  max = 100,
  warnAt = DEFAULT_WARN_AT,
): Tone {
  if (value >= max) return "danger";

  if (value >= max * warnAt) return "warning";

  return "normal";
}

const MeterContext = createContext({
  value: 0,
  max: 100,
  warnAt: DEFAULT_WARN_AT,
});

const INDICATOR_TONE: Record<Tone, string> = {
  normal: "bg-ui-tag-green-icon",
  warning: "bg-ui-tag-orange-icon",
  danger: "bg-ui-tag-red-icon",
};

type RootProps = MeterPrimitive.Root.Props & {
  /** Share of max (0 to 1) where `tone="auto"` starts to warn. */
  warnAt?: number;
};

// Base UI appends a visually hidden `<span role="presentation">x</span>` to
// every meter root. Some screen readers announce it as "x", so we render the
// root ourselves with only the caller's children. The label, value and
// aria-value* attributes still come from Base UI.
function Root({
  className,
  children,
  warnAt = DEFAULT_WARN_AT,
  ...props
}: RootProps) {
  return (
    <MeterContext.Provider
      value={{ value: props.value, max: props.max ?? 100, warnAt }}
    >
      <MeterPrimitive.Root
        className={clx("flex w-full flex-col gap-y-2", className)}
        render={({ children: _withPlaceholder, ...rootProps }) => (
          <div {...rootProps}>{children}</div>
        )}
        {...props}
      />
    </MeterContext.Provider>
  );
}

function Label({ className, ...props }: MeterPrimitive.Label.Props) {
  return (
    <MeterPrimitive.Label
      className={clx("txt-compact-small-plus text-ui-fg-base", className)}
      {...props}
    />
  );
}

function Value({ className, ...props }: MeterPrimitive.Value.Props) {
  return (
    <MeterPrimitive.Value
      className={clx(
        "txt-compact-small text-ui-fg-subtle tabular-nums",
        className,
      )}
      {...props}
    />
  );
}

const TRACK_HEIGHT = { sm: "h-1", md: "h-2" } as const;

type TrackProps = MeterPrimitive.Track.Props & {
  /** sm for limit rows and table cells, md for a headline meter. */
  size?: keyof typeof TRACK_HEIGHT;
};

function Track({ className, size = "md", ...props }: TrackProps) {
  return (
    <MeterPrimitive.Track
      className={clx(
        "bg-ui-bg-component w-full overflow-hidden rounded-full",
        TRACK_HEIGHT[size],
        className,
      )}
      {...props}
    />
  );
}

type IndicatorProps = MeterPrimitive.Indicator.Props & {
  /** Colour ramp. `auto` picks it from the meter's value and `warnAt`. */
  tone?: Tone | "auto";
};

function Indicator({ className, tone = "normal", ...props }: IndicatorProps) {
  const { value, max, warnAt } = useContext(MeterContext);
  const paint = tone === "auto" ? meterTone(value, max, warnAt) : tone;

  return (
    <MeterPrimitive.Indicator
      className={clx(
        "h-full rounded-full transition-[width] duration-300 ease-out",
        INDICATOR_TONE[paint],
        className,
      )}
      {...props}
    />
  );
}

export interface MeterSegment {
  /** Names the part; also its React key, so labels must be unique. */
  label: string;
  value: number;
  className: string;
}

/**
 * Stacked parts inside a Track instead of one Indicator, each as wide as its
 * share of max: usage split by source, or plan and extra tokens. Widths are
 * flex shares, so the gaps between parts never push the bar past its track;
 * parts that add up to more than max fill the track in proportion.
 */
function Segments({ segments }: { segments: MeterSegment[] }) {
  const { max } = useContext(MeterContext);
  const rest = max - segments.reduce((sum, segment) => sum + segment.value, 0);

  return (
    <div className="flex h-full w-full gap-0.5">
      {segments.map((segment) => (
        <div
          key={segment.label}
          className={clx("h-full", segment.className)}
          style={{ flexGrow: segment.value, flexBasis: 0 }}
        />
      ))}
      {rest > 0 && <div aria-hidden style={{ flexGrow: rest, flexBasis: 0 }} />}
    </div>
  );
}

export const Meter = Object.assign(Root, {
  Label,
  Value,
  Track,
  Indicator,
  Segments,
});
