"use client";

import { Badge, Container, StatusBadge, Text, clx } from "@medusajs/ui";
import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_WARN_AT, Meter, meterTone } from "./meter";

// A plan usage card: one headline meter split by source, the plan's counted
// limits as thin rows, and a footer that changes with how full the plan is.
// All copy comes from the caller, so the card has no i18n of its own.

export type UsageState = "ok" | "warn" | "limit";

/** How each state looks; the one place a state picks its colours. */
const STATE = {
  normal: { state: "ok", badge: undefined, text: "text-ui-fg-subtle" },
  warning: { state: "warn", badge: "orange", text: "text-ui-tag-orange-text" },
  danger: { state: "limit", badge: "red", text: "text-ui-fg-error" },
} as const;

const lookOf = (percent: number, warnAt: number) =>
  STATE[meterTone(percent, 100, warnAt)];

/** ok below `warnAt`, warn from it, limit once the plan is spent. */
export function usageState(
  percent: number,
  warnAt = DEFAULT_WARN_AT,
): UsageState {
  return lookOf(percent, warnAt).state;
}

/** Series colours in order (DESIGN §3 Charts); one per source, at most five. */
const SOURCE_COLORS = [
  "bg-(--chart-1)",
  "bg-(--chart-2)",
  "bg-(--chart-3)",
  "bg-(--chart-4)",
  "bg-(--chart-5)",
] as const;

const clampPercent = (value: number): number =>
  Math.min(Math.max(value, 0), 100);

const percentFormat = new Intl.NumberFormat(undefined, {
  style: "percent",
  maximumFractionDigits: 1,
});

const formatPercent = (percent: number): string =>
  percentFormat.format(percent / 100);

/** The card's warnAt, so its Limit rows warn at the same point. */
const WarnAtContext = createContext(DEFAULT_WARN_AT);

export interface UsageSource {
  label: string;
  /** Percent of the plan this source used; the sources add up to `value`. */
  value: number;
}

export interface UsageMeterProps {
  title: string;
  plan?: ReactNode;
  /** Right of the title, such as the renewal countdown. */
  aside?: ReactNode;
  /** Percent of the plan used, 0 to 100; anything outside is clamped. */
  value: number;
  /** Words after the big percentage. */
  unit?: ReactNode;
  /**
   * The used share split by source, at most five: merge the rest into one
   * "other" source before passing them in.
   */
  sources?: UsageSource[];
  warnAt?: number;
  /** Badge beside the percentage once the plan warns or is spent. */
  badge?: Partial<Record<Exclude<UsageState, "ok">, string>>;
  status?: (state: UsageState) => ReactNode;
  action?: (state: UsageState) => ReactNode;
  /** Percentages as text; defaults to the browser locale (12,5% in vi). */
  format?: (percent: number) => string;
  /** UsageMeter.Limit rows. */
  children?: ReactNode;
  className?: string;
}

function Root({
  title,
  plan,
  aside,
  value,
  unit,
  sources = [],
  warnAt = DEFAULT_WARN_AT,
  badge,
  status,
  action,
  format = formatPercent,
  children,
  className,
}: UsageMeterProps) {
  const percent = clampPercent(value);
  const look = lookOf(percent, warnAt);
  const badgeText = look.state === "ok" ? undefined : badge?.[look.state];
  const footer = status?.(look.state) ?? null;
  const footerAction = action?.(look.state) ?? null;
  const shown = sources.slice(0, SOURCE_COLORS.length);

  return (
    <WarnAtContext.Provider value={warnAt}>
      <Container className={clx("divide-y p-0", className)}>
        <div className="px-5 py-4">
          <Meter value={percent} max={100} warnAt={warnAt}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <Meter.Label className="txt-compact-medium-plus">
                  {title}
                </Meter.Label>
                {plan && (
                  <Badge size="2xsmall" color="grey">
                    {plan}
                  </Badge>
                )}
              </div>
              {aside}
            </div>
            <div className="flex items-end justify-between gap-3">
              <div className="flex min-w-0 items-baseline gap-2">
                <Meter.Value
                  className={clx(
                    "txt-xlarge font-medium text-ui-fg-base",
                    look.state === "limit" && "text-ui-fg-error",
                  )}
                >
                  {() => format(percent)}
                </Meter.Value>
                {unit && (
                  <Text size="small" className="text-ui-fg-subtle truncate">
                    {unit}
                  </Text>
                )}
              </div>
              {badgeText && look.badge && (
                <StatusBadge color={look.badge}>{badgeText}</StatusBadge>
              )}
            </div>
            <Meter.Track className="relative">
              {shown.length > 0 ? (
                <Meter.Segments
                  segments={shown.map((source, index) => ({
                    ...source,
                    className: SOURCE_COLORS[index]!,
                  }))}
                />
              ) : (
                <Meter.Indicator tone="auto" />
              )}
              <div
                aria-hidden
                className="bg-ui-bg-base absolute inset-y-0 w-0.5"
                style={{ left: `${clampPercent(warnAt * 100)}%` }}
              />
            </Meter.Track>
          </Meter>
          {shown.length > 0 && (
            <ul className="mt-3 space-y-1">
              {shown.map((source, index) => (
                <li key={source.label} className="flex items-center gap-2">
                  <span
                    className={clx(
                      "size-2 shrink-0 rounded-sm",
                      SOURCE_COLORS[index],
                    )}
                  />
                  <Text size="small" className="text-ui-fg-subtle truncate">
                    {source.label}
                  </Text>
                  <Text size="small" className="ml-auto tabular-nums">
                    {format(source.value)}
                  </Text>
                </li>
              ))}
            </ul>
          )}
        </div>
        {children && <div className="space-y-3 px-5 py-4">{children}</div>}
        {(footer || footerAction) && (
          <div className="flex items-center justify-between gap-3 px-5 py-3">
            <Text as="div" size="xsmall" className={look.text}>
              {footer}
            </Text>
            {footerAction}
          </div>
        )}
      </Container>
    </WarnAtContext.Provider>
  );
}

export interface UsageLimitProps {
  label: string;
  used: number;
  /** null means the plan has no limit. */
  limit: number | null;
  format?: (value: number) => string;
  /** Shown instead of "used / limit" when there is no limit. */
  unlimitedLabel?: string;
  /** Defaults to the card's warnAt. */
  warnAt?: number;
}

/** One counted plan limit (channels, seats, profiles, storage) as a thin row. */
function Limit({
  label,
  used,
  limit,
  format = String,
  unlimitedLabel,
  warnAt,
}: UsageLimitProps) {
  const cardWarnAt = useContext(WarnAtContext);

  if (limit === null) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <Text size="small" className="text-ui-fg-subtle truncate">
            {label}
          </Text>
          <Text size="small" className="shrink-0 tabular-nums">
            {unlimitedLabel ?? format(used)}
          </Text>
        </div>
        <div
          aria-hidden
          className="h-1 rounded-full bg-[repeating-linear-gradient(135deg,var(--border-base)_0_4px,transparent_4px_8px)]"
        />
      </div>
    );
  }

  // A zero limit is full from the start; Base UI needs a max above zero.
  const max = Math.max(limit, 1);
  const value = limit > 0 ? Math.min(used, limit) : max;

  return (
    <Meter
      value={value}
      max={max}
      warnAt={warnAt ?? cardWarnAt}
      className="gap-y-1.5"
    >
      <div className="flex items-baseline justify-between gap-3">
        <Meter.Label className="txt-compact-small text-ui-fg-subtle truncate">
          {label}
        </Meter.Label>
        <Meter.Value
          className={clx(
            "txt-compact-small shrink-0 text-ui-fg-base",
            used >= limit && "text-ui-fg-error",
          )}
        >
          {() => `${format(used)} / ${format(limit)}`}
        </Meter.Value>
      </div>
      <Meter.Track size="sm">
        <Meter.Indicator tone="auto" />
      </Meter.Track>
    </Meter>
  );
}

export const UsageMeter = Object.assign(Root, { Limit });
