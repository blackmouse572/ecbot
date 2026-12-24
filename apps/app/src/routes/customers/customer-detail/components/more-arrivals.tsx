import type { ArrivalKind } from "@/components/customer-arrival/constants";
import { useArrivalText } from "@/components/customer-arrival/use-arrival-text";
import type { CustomerArrivalGetResponseDto } from "@/hooks/api/customer-arrivals";
import { useDate } from "@/hooks/use-date";
import { Tooltip } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type MoreArrivalsProps = {
  /** Every arrival, newest first; the first one is already shown. */
  arrivals: CustomerArrivalGetResponseDto[];
};

/** "+2" after Đến từ: the earlier arrivals, listed with their dates on hover. */
export const MoreArrivals: FC<MoreArrivalsProps> = ({ arrivals }) => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();
  const textOf = useArrivalText();
  const earlier = arrivals.slice(1);

  if (earlier.length < 1) return null;

  return (
    <Tooltip
      content={
        <ul className="flex flex-col gap-y-1.5">
          {earlier.map((arrival) => {
            const text = textOf(arrival);

            return (
              <li key={arrival.id} className="flex flex-col">
                <span>{text.title}</span>
                <span className="text-ui-fg-muted">
                  {t(`customerArrival.kind.${arrival.kind as ArrivalKind}`)} ·{" "}
                  {getShortDate(arrival.createdAt)}
                </span>
              </li>
            );
          })}
        </ul>
      }
    >
      <button
        type="button"
        aria-label={t("customerArrival.more", { count: earlier.length })}
        className="bg-ui-tag-blue-bg text-ui-tag-blue-text txt-compact-xsmall-plus rounded-md px-1.5"
      >
        +{earlier.length}
      </button>
    </Tooltip>
  );
};
