import { Container, Skeleton, Text, clx } from "@medusajs/ui";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  icon: ReactNode;
  label: string;
  /** The value for the range, formatted. */
  value?: string;
  /** "+2", "-2,9 điểm"; left out when there is nothing to compare. */
  change?: string;
  /** Whether the change is good news, which picks its colour. */
  better?: boolean;
  /** The range before and the range itself, as a share of the larger, with
   * their formatted values. */
  compare?: { before: [number, string]; now: [number, string] };
  days: number;
  /** Beside the label, e.g. the reply rate's ring. */
  aside?: ReactNode;
  /** Under the number when there is no comparison. */
  footer?: ReactNode;
  isLoading: boolean;
};

/**
 * One result of the sends: a big number with its change, then the range
 * before and the range itself as two short bars. A phone shows the earlier
 * value as one line instead of the bars.
 */
export const ResultCard: FC<Props> = ({
  icon,
  label,
  value,
  change,
  better,
  compare,
  days,
  aside,
  footer,
  isLoading,
}) => {
  const { t } = useTranslation();
  const max = compare ? Math.max(compare.before[0], compare.now[0], 1) : 1;
  const rows = compare && [
    {
      key: "before",
      text: t("marketing.overview.results.before", { days }),
      share: compare.before[0] / max,
      value: compare.before[1],
      bar: "bg-ui-bg-component-hover",
    },
    {
      key: "now",
      text: t("marketing.overview.results.now", { days }),
      share: compare.now[0] / max,
      value: compare.now[1],
      bar: "bg-ui-tag-blue-icon",
    },
  ];

  return (
    <Container className="flex flex-col gap-y-2 px-4 py-4 sm:px-5">
      <div className="flex items-start justify-between gap-x-2">
        <div className="flex min-w-0 items-center gap-x-2">
          <span className="text-ui-fg-subtle shrink-0 [&>svg]:size-4">
            {icon}
          </span>
          <Text size="small" leading="compact" className="truncate">
            {label}
          </Text>
        </div>
        {aside}
      </div>
      {isLoading || value === undefined ? (
        <Skeleton className="h-8 w-20" />
      ) : (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-ui-fg-base text-2xl font-medium leading-8 tabular-nums">
            {value}
          </span>
          {change && (
            <span
              className={clx(
                "txt-compact-xsmall-plus whitespace-nowrap rounded-md px-1.5 py-0.5 tabular-nums",
                better
                  ? "bg-ui-tag-green-bg text-ui-tag-green-text"
                  : "bg-ui-tag-red-bg text-ui-tag-red-text",
              )}
            >
              {change}
            </span>
          )}
        </div>
      )}
      {rows && !isLoading && (
        <>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 max-sm:hidden">
            {rows.map((row) => (
              <div key={row.key} className="contents">
                <dt className="txt-compact-xsmall text-ui-fg-subtle">
                  {row.text}
                </dt>
                <dd
                  aria-hidden
                  className="bg-ui-bg-component h-1.5 rounded-full"
                >
                  <div
                    className={clx("h-full rounded-full", row.bar)}
                    style={{ width: `${row.share * 100}%` }}
                  />
                </dd>
                <dd className="txt-compact-xsmall text-ui-fg-subtle text-right tabular-nums">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
          <Text size="xsmall" className="text-ui-fg-subtle sm:hidden">
            {rows[0].text}: {rows[0].value}
          </Text>
        </>
      )}
      {footer}
    </Container>
  );
};
