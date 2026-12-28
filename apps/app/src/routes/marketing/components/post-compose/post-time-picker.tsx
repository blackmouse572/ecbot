import { useDate } from "@/hooks/use-date";
import { I18nProvider } from "@/providers/i18n/i18n-provider";
import { Button, Calendar, clx, Popover, Text } from "@medusajs/ui";
import { ScrollArea } from "@repo/ui/components";
import { IconCalendarEvent } from "@tabler/icons-react";
import { forwardRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SLOT_MS, timeSlots, withPostDaySlot, withPostTime } from "./utils";

type Props = Omit<React.ComponentProps<typeof Button>, "value" | "onChange"> & {
  /** A datetime-local value, "" when nothing is picked. */
  value: string;
  onChange: (value: string) => void;
};

/** Hẹn giờ: the day on a calendar, the time from half-hour slots beside it. */
export const PostTimePicker = forwardRef<HTMLButtonElement, Props>(
  ({ value, onChange, className, ...props }, ref) => {
    const { t } = useTranslation();
    const { formatDate } = useDate();
    const [open, setOpen] = useState(false);
    const at = value ? new Date(value) : null;
    const time = value.slice(11, 16);

    return (
      <Popover open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <Button
            {...props}
            ref={ref}
            type="button"
            size="small"
            variant="secondary"
            // In a form, the name is the field label and then this value.
            aria-labelledby={
              props["aria-labelledby"] &&
              `${props["aria-labelledby"]} ${props.id}`
            }
            aria-label={`${t("marketing.compose.when.at")}: ${
              at
                ? formatDate(at, "EEEE d/M, HH:mm")
                : t("marketing.compose.when.pick")
            }`}
            className={clx("justify-between tabular-nums", className)}
          >
            {at
              ? formatDate(at, "EEEE d/M, HH:mm")
              : t("marketing.compose.when.pick")}
            <IconCalendarEvent className="text-ui-fg-muted size-4" />
          </Button>
        </Popover.Trigger>
        <Popover.Content
          align="start"
          collisionPadding={8}
          className="flex w-auto overflow-y-auto p-0 max-sm:flex-col"
        >
          <div className="shrink-0 p-3">
            <I18nProvider>
              <Calendar
                aria-label={t("marketing.compose.when.at")}
                // Late at night today has no slot left, so it starts tomorrow.
                minValue={new Date(Date.now() + SLOT_MS)}
                value={at}
                onChange={(day) => {
                  if (day) onChange(withPostDaySlot(value, day));
                }}
              />
            </I18nProvider>
          </div>
          <div className="border-ui-border-base relative max-sm:h-44 max-sm:border-t sm:w-32 sm:border-s">
            <div className="absolute inset-0 flex flex-col">
              <Text
                size="xsmall"
                weight="plus"
                className="text-ui-fg-subtle px-3 pt-3 pb-1"
              >
                {t("marketing.compose.when.time")}
              </Text>
              {at ? (
                <ScrollArea className="min-h-0 flex-1">
                  <div className="grid gap-1.5 px-3 pt-1 pb-3 max-sm:grid-cols-3">
                    {timeSlots(value).map((slot) => (
                      <Button
                        key={slot}
                        // The list opens on the picked time.
                        ref={
                          slot === time
                            ? (node) =>
                                node?.scrollIntoView?.({ block: "center" })
                            : undefined
                        }
                        type="button"
                        size="small"
                        variant={slot === time ? "primary" : "secondary"}
                        aria-pressed={slot === time}
                        className="w-full justify-center tabular-nums"
                        onClick={() => {
                          onChange(withPostTime(value, slot));
                          setOpen(false);
                        }}
                      >
                        {slot}
                      </Button>
                    ))}
                  </div>
                </ScrollArea>
              ) : (
                <Text size="small" className="text-ui-fg-muted px-3 py-1">
                  {t("marketing.compose.when.dayFirst")}
                </Text>
              )}
            </div>
          </div>
        </Popover.Content>
      </Popover>
    );
  },
);
PostTimePicker.displayName = "PostTimePicker";
