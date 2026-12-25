import type { CustomerArrivalGetResponseDto } from "@repo/client";
import { Button, Text } from "@medusajs/ui";
import { Skeleton } from "@repo/ui/common-components";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { ArrivalRow } from "./arrival-row";

type Props = {
  arrivals: CustomerArrivalGetResponseDto[];
  isPending?: boolean;
  isError?: boolean;
};

const KEY = "customerArrival.block";

/** "Khách đến từ": the latest arrival, the earlier ones folded under it. */
export const ArrivalBlock: FC<Props> = ({ arrivals, isPending, isError }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  if (isPending) return <Skeleton className="h-14 w-full" />;
  if (isError) {
    return (
      <Text size="small" className="text-ui-fg-error">
        {t(`${KEY}.loadFailed`)}
      </Text>
    );
  }
  if (arrivals.length === 0) return null;

  const [latest, ...earlier] = arrivals;

  return (
    <div className="flex flex-col gap-y-2">
      <div className="flex items-center justify-between">
        <Text size="small" weight="plus">
          {t(`${KEY}.title`)}
        </Text>
        {arrivals.length > 1 && (
          <Text size="xsmall" className="text-ui-fg-muted">
            {t(`${KEY}.times`, { count: arrivals.length })}
          </Text>
        )}
      </div>
      <ArrivalRow arrival={latest} />
      {earlier.length > 0 && (
        <>
          <Button
            size="small"
            variant="transparent"
            className="text-ui-fg-interactive self-start px-0"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            {t(open ? `${KEY}.hideEarlier` : `${KEY}.showEarlier`, {
              count: earlier.length,
            })}
            {open ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />}
          </Button>
          {open && (
            <div className="border-ui-border-base flex flex-col gap-y-3 border-t pt-3">
              {earlier.map((arrival) => (
                <ArrivalRow key={arrival.id} arrival={arrival} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
