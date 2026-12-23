import { SubtleNumber } from "@/components/common/subtle-number/subtle-number";
import { Badge, Container, Skeleton, Text, clx } from "@medusajs/ui";
import {
  IconCaretDownFilled,
  IconCaretUpFilled,
  type Icon,
} from "@tabler/icons-react";
import { useMemo, type FC } from "react";
import { useTranslation } from "react-i18next";
import { Sparkline } from "./sparkline";

export type NumberTone = "purple" | "blue" | "orange" | "green";

const TONE: Record<NumberTone, { chip: string; line: string }> = {
  purple: {
    chip: "bg-ui-tag-purple-bg text-ui-tag-purple-icon",
    line: "text-ui-tag-purple-icon",
  },
  blue: {
    chip: "bg-ui-tag-blue-bg text-ui-tag-blue-icon",
    line: "text-ui-tag-blue-icon",
  },
  orange: {
    chip: "bg-ui-tag-orange-bg text-ui-tag-orange-icon",
    line: "text-ui-tag-orange-icon",
  },
  green: {
    chip: "bg-ui-tag-green-bg text-ui-tag-green-icon",
    line: "text-ui-tag-green-icon",
  },
};

type Props = {
  icon: Icon;
  tone: NumberTone;
  label: string;
  today: number;
  yesterday: number;
  week: number[];
  unit?: string;
  /** Share of today's chats, as a whole percent. */
  share?: number;
  isLoading: boolean;
};

/** One of the four numbers on Hôm nay: today big, against yesterday, with
 * the last 7 days as a line. */
export const TodayNumberCard: FC<Props> = ({
  icon: CardIcon,
  tone,
  label,
  today,
  yesterday,
  week,
  unit,
  share,
  isLoading,
}) => {
  const { t, i18n } = useTranslation();
  const number = useMemo(
    () => new Intl.NumberFormat(i18n.language),
    [i18n.language],
  );
  const change = today - yesterday;
  const Caret = change > 0 ? IconCaretUpFilled : IconCaretDownFilled;
  // A phone card is about 9rem wide: a long number steps down a size there so
  // it and its unit stay on one line. Wider cards keep the big size.
  const digits = number.format(today).length;
  const size = digits > 6 ? "text-xl" : digits > 5 ? "text-2xl" : "text-3xl";

  return (
    <Container
      data-today-number
      className="@container flex flex-col gap-y-2 p-4"
    >
      <div className="flex items-center gap-x-2">
        <span
          className={clx(
            "flex size-6 shrink-0 items-center justify-center rounded-md",
            TONE[tone].chip,
          )}
        >
          <CardIcon size={16} stroke={1.5} aria-hidden />
        </span>
        <Text asChild size="small" className="text-ui-fg-subtle truncate">
          <h3>{label}</h3>
        </Text>
      </div>
      {isLoading ? (
        <div className="flex flex-col gap-y-2 py-1">
          <Skeleton className="h-8 w-16" />
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : (
        <div className="animate-reveal flex flex-col gap-y-1">
          {/* When the share and the change don't fit beside the number, they
              wrap as one group to the right of the next line. */}
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <SubtleNumber
              value={today}
              format={number.format}
              className={clx(
                "text-ui-fg-base font-medium @min-[12rem]:text-3xl",
                size,
              )}
            />
            {unit && (
              <Text size="small" className="text-ui-fg-subtle">
                {unit}
              </Text>
            )}
            {(share !== undefined || change !== 0) && (
              <span
                data-number-extras
                className="ml-auto flex items-center gap-x-1.5"
              >
                {share !== undefined && (
                  <Badge size="2xsmall" className="tabular-nums">
                    <span aria-hidden>{share}%</span>
                    <span className="sr-only">
                      {t("dashboard.today.numbers.share", { value: share })}
                    </span>
                  </Badge>
                )}
                {change !== 0 && (
                  <span className="txt-compact-xsmall-plus text-ui-fg-subtle flex items-center tabular-nums">
                    <Caret size={12} aria-hidden />
                    <span aria-hidden>{number.format(Math.abs(change))}</span>
                    <span className="sr-only">
                      {t(
                        change > 0
                          ? "dashboard.today.numbers.up"
                          : "dashboard.today.numbers.down",
                        { value: number.format(Math.abs(change)) },
                      )}
                    </span>
                  </span>
                )}
              </span>
            )}
          </div>
          <Text size="xsmall" className="text-ui-fg-muted tabular-nums">
            {t("dashboard.today.numbers.yesterday", {
              value: number.format(yesterday),
            })}
          </Text>
          <Sparkline values={week} className={clx("mt-1", TONE[tone].line)} />
        </div>
      )}
    </Container>
  );
};
