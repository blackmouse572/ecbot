import { PlaceholderCell } from "@/components/table/table-cells/common/placeholder-cell";
import type { CustomerTagGetResponseDto } from "@/hooks/api/customer-tags";
import { Badge, Tooltip } from "@medusajs/ui";
import type { FC } from "react";

/** Tags shown before the rest fold into "+N". */
const SHOWN_TAGS = 1;

type Props = {
  tags: CustomerTagGetResponseDto[];
};

const tagLabel = (tag: CustomerTagGetResponseDto) =>
  tag.emoji ? `${tag.emoji} ${tag.name}` : tag.name;

/** Nhãn: the first tags as badges, the rest listed on hover of "+N". */
export const TagsCell: FC<Props> = ({ tags }) => {
  if (!tags.length) return <PlaceholderCell />;

  const rest = tags.slice(SHOWN_TAGS);

  return (
    <div className="flex items-center gap-x-1">
      {tags.slice(0, SHOWN_TAGS).map((tag) => (
        <Badge key={tag.id} size="2xsmall" className="whitespace-nowrap">
          {tagLabel(tag)}
        </Badge>
      ))}
      {rest.length > 0 && (
        <Tooltip content={rest.map(tagLabel).join(", ")}>
          <Badge size="2xsmall">+{rest.length}</Badge>
        </Tooltip>
      )}
    </div>
  );
};
