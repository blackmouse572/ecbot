import type { CustomerTagGetResponseDto } from "@/hooks/api/customer-tags";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { CustomerTagRowActions } from "./customer-tag-row-actions";
import { TagAgentActionCell } from "./tag-agent-action-cell";
import { TagCustomersCell } from "./tag-customers-cell";

type Props = {
  tag: CustomerTagGetResponseDto;
  onEdit: (tag: CustomerTagGetResponseDto) => void;
};

/** Phone row: name and ⋯, the description, then the choice and the count. */
export const CustomerTagCard: FC<Props> = ({ tag, onEdit }) => (
  <div className="txt-compact-small flex flex-col gap-y-2">
    <div className="flex items-start justify-between gap-x-2">
      <div className="flex min-w-0 flex-col gap-y-0.5">
        <Text size="small" weight="plus" leading="compact">
          {tag.emoji && <span>{tag.emoji} </span>}
          {tag.name}
        </Text>
        {tag.description && (
          <Text size="small" className="text-ui-fg-subtle line-clamp-2">
            {tag.description}
          </Text>
        )}
      </div>
      <CustomerTagRowActions tag={tag} onEdit={onEdit} />
    </div>
    <div className="flex items-center justify-between gap-x-2">
      <TagAgentActionCell tag={tag} />
      <TagCustomersCell tagId={tag.id} count={tag.customerCount} />
    </div>
  </div>
);
