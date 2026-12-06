"use client";

import { Container, Text, clx } from "@medusajs/ui";
import type { ReactNode } from "react";
import { DEFAULT_WARN_AT, Meter, meterTone } from "./meter";

// A plan usage card: one headline meter split by source, the plan's counted
// limits as thin rows, and a footer that changes with how full the plan is.
// All copy comes from the caller, so the card has no i18n of its own.

export type UsageState = "ok" | "warn" | "limit";

/** ok below `warnAt`, warn from it, limit once the plan is spent. */
export function usageState(
  percent: number,
  warnAt = DEFAULT_WARN_AT,
): UsageState {
  const tone = meterTone(percent, 100, warnAt);

  if (tone === "danger") return "limit";

  if (tone === "warning") return "warn";

  return "ok";
}

// One accent, darkest first; anything past the third source is grey ("Khác").
const SOURCE_COLORS = [
  "bg-ui-bg-interactive",
  "bg-ui-tag-blue-icon",
  "bg-ui-tag-blue-border",
];

const sourceColor = (index: number) =>
  SOURCE_COLORS[index] ?? "bg-ui-tag-neutral-icon";

const BADGE_TONE: Record<Exclude<UsageState, "ok">, string> = {
  warn: "bg-ui-tag-orange-bg text-ui-tag-orange-text",
  limit: "bg-ui-tag-red-bg text-ui-tag-red-text",
};

const STATUS_TONE: Record<UsageState, string> = {
  ok: "text-ui-fg-subtle",
  warn: "text-ui-tag-orange-text",
  limit: "text-ui-fg-error",
};

type UsageMeterProps = {
  title: string;
  plan?: ReactNode;
  /** Right of the title, such as the renewal countdown. */
  aside?: ReactNode;
  /** Percent of the plan used, 0 to 100. */
  value: number;
  /** Words after the big percentage. */
  unit?: ReactNode;
  /** Share of the plan each source used, in percent; at most four. */
  sources?: { label: string; value: number }[];
  warnAt?: number;
  /** Badge beside the percentage once the plan warns or is spent. */
  badge?: Partial<Record<Exclude<UsageState, "ok">, string>>;
  status?: (state: UsageState) => ReactNode;
  action?: (state: UsageState) => ReactNode;
  /** UsageMeter.Limit rows. */
  children?: ReactNode;
  className?: string;
};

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
  children,
  className,
}: UsageMeterProps) {
  const state = usageState(value, warnAt);
  const badgeText = state === "ok" ? undefined : badge?.[state];
  const badgeTone = state === "ok" ? undefined : BADGE_TONE[state];
  const footer = status?.(state) ?? null;
  const footerAction = action?.(state) ?? null;

  return (
    <Container className={clx("divide-y p-0", className)}>
      <div className="px-5 py-4">
        <Meter value={Math.min(value, 100)} max={100} warnAt={warnAt}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <Meter.Label className="txt-compact-medium-plus">
                {title}
              </Meter.Label>
              {plan && (
                <span className="bg-ui-tag-neutral-bg text-ui-tag-neutral-text border-ui-tag-neutral-border txt-compact-xsmall-plus truncate rounded-md border px-1.5">
                  {plan}
                </span>
              )}
            </div>
            {aside}
          </div>
          <div className="mt-2 flex items-end justify-between gap-3">
            <div className="flex min-w-0 items-baseline gap-2">
              <span
                className={clx(
                  "text-[28px] leading-8 font-medium tracking-tight tabular-nums",
                  state === "limit" && "text-ui-fg-error",
                )}
              >
                {value}%
              </span>
              {unit && (
                <Text size="small" className="text-ui-fg-subtle truncate">
                  {unit}
                </Text>
              )}
            </div>
            {badgeText && (
              <span
                role="status"
                className={clx(
                  "txt-compact-xsmall-plus mb-1 rounded-md px-1.5",
                  badgeTone,
                )}
              >
                {badgeText}
              </span>
            )}
          </div>
          <Meter.Track className="bg-ui-border-base relative">
            {sources.length > 0 ? (
              <Meter.Segments
                segments={sources.map((source, index) => ({
                  value: source.value,
                  className: sourceColor(index),
                }))}
              />
            ) : (
              <Meter.Indicator tone="auto" />
            )}
            <div
              aria-hidden
              className="bg-ui-bg-base absolute inset-y-0 w-0.5"
              style={{ left: `${warnAt * 100}%` }}
            />
          </Meter.Track>
        </Meter>
        {sources.length > 0 && (
          <ul className="mt-3 space-y-1">
            {sources.map((source, index) => (
              <li key={source.label} className="flex items-center gap-2">
                <span
                  className={clx(
                    "size-2 shrink-0 rounded-sm",
                    sourceColor(index),
                  )}
                />
                <Text size="small" className="text-ui-fg-subtle truncate">
                  {source.label}
                </Text>
                <Text size="small" className="ml-auto tabular-nums">
                  {source.value}%
                </Text>
              </li>
            ))}
          </ul>
        )}
      </div>
      {children && <div className="space-y-3 px-5 py-4">{children}</div>}
      {(footer || footerAction) && (
        <div className="flex items-center justify-between gap-3 px-5 py-3">
          <Text size="xsmall" className={STATUS_TONE[state]}>
            {footer}
          </Text>
          {footerAction}
        </div>
      )}
    </Container>
  );
}

type LimitProps = {
  label: string;
  used: number;
  /** null means the plan has no limit. */
  limit: number | null;
  format?: (value: number) => string;
  /** Shown instead of "used / limit" when there is no limit. */
  unlimitedLabel?: string;
  warnAt?: number;
};

/** One counted plan limit (channels, seats, profiles, storage) as a thin row. */
function Limit({
  label,
  used,
  limit,
  format = String,
  unlimitedLabel,
  warnAt,
}: LimitProps) {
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
  const max = limit > 0 ? limit : 1;
  const value = limit > 0 ? Math.min(used, limit) : 1;

  return (
    <Meter value={value} max={max} warnAt={warnAt} className="gap-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <Meter.Label className="txt-compact-small text-ui-fg-subtle truncate">
          {label}
        </Meter.Label>
        <Text
          size="small"
          className={clx(
            "shrink-0 tabular-nums",
            used >= limit && "text-ui-fg-error",
          )}
        >
          {`${format(used)} / ${format(limit)}`}
        </Text>
      </div>
      <Meter.Track size="sm" className="bg-ui-border-base">
        <Meter.Indicator tone="auto" />
      </Meter.Track>
    </Meter>
  );
}

export const UsageMeter = Object.assign(Root, { Limit });
