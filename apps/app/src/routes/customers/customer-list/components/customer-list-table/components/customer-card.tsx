import { MarketingStageBadge } from "@/components/customer-marketing";
import type { CustomerGetResponseDto } from "@/hooks/api";
import type { CustomerTagGetResponseDto } from "@/hooks/api/customer-tags";
import { useDate } from "@/hooks/use-date";
import { Badge, Text } from "@medusajs/ui";
import type { FC } from "react";
import { CustomerNameCell } from "./customer-name-cell";

type Props = {
  customer: CustomerGetResponseDto;
  tags: CustomerTagGetResponseDto[];
};

/** Tags shown on a phone card before the rest fold into "+N". */
const SHOWN_TAGS = 2;

/** A customer on a phone: who, when they last wrote, stage and tags. */
export const CustomerCard: FC<Props> = ({ customer, tags }) => {
  const { getShortDate } = useDate();
  const rest = tags.length - SHOWN_TAGS;

  return (
    <div className="flex flex-col gap-y-2">
      <div className="flex items-start justify-between gap-x-2">
        <CustomerNameCell customer={customer} />
        {customer.lastMessageAt && (
          <Text size="xsmall" className="text-ui-fg-muted shrink-0">
            {getShortDate(customer.lastMessageAt)}
          </Text>
        )}
      </div>
      {(customer.marketing || tags.length > 0) && (
        <div className="flex flex-wrap items-center gap-1">
          {customer.marketing && (
            <MarketingStageBadge
              stage={customer.marketing.stage}
              dormant={customer.marketing.dormant}
            />
          )}
          {tags.slice(0, SHOWN_TAGS).map((tag) => (
            <Badge key={tag.id} size="2xsmall">
              {tag.emoji ? `${tag.emoji} ${tag.name}` : tag.name}
            </Badge>
          ))}
          {rest > 0 && <Badge size="2xsmall">+{rest}</Badge>}
        </div>
      )}
    </div>
  );
};
