import { useDate } from "@/hooks/use-date";
import type { CustomerArrivalGetResponseDto } from "@repo/client";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { ArrivalIcon } from "./arrival-icon";
import { useArrivalText } from "./use-arrival-text";

type Props = { arrival: CustomerArrivalGetResponseDto };

/** One arrival: what it was, its kind and when. */
export const ArrivalRow: FC<Props> = ({ arrival }) => {
  const text = useArrivalText()(arrival);
  const { getShortDate } = useDate();

  return (
    <div className="flex min-w-0 items-center gap-x-3">
      <ArrivalIcon kind={arrival.kind} photoUrl={arrival.detail.photoUrl} />
      <div className="flex min-w-0 flex-col">
        <Text
          size="small"
          weight="plus"
          className="truncate"
          title={text.title}
        >
          {text.title}
        </Text>
        <Text size="xsmall" className="text-ui-fg-subtle truncate">
          {text.kind} · {getShortDate(arrival.createdAt)}
        </Text>
      </div>
    </div>
  );
};
