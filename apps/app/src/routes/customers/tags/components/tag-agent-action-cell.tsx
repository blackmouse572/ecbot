import type { CustomerTagGetResponseDto } from "@/hooks/api/customer-tags";
import { StatusBadge } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { tagAgentActionOf } from "../tag-agent-action";

type Props = { tag: CustomerTagGetResponseDto };

/** "Chỉ gắn nhãn" stays quiet; the two that reach the team get a badge. */
export const TagAgentActionCell: FC<Props> = ({ tag }) => {
  const { t } = useTranslation();
  const action = tagAgentActionOf(tag);
  const label = t(`settings.customerTags.agentAction.${action}.label`);

  if (action === "tag") {
    return <span className="text-ui-fg-muted">{label}</span>;
  }
  return (
    <StatusBadge color={action === "handoff" ? "orange" : "blue"}>
      {label}
    </StatusBadge>
  );
};
