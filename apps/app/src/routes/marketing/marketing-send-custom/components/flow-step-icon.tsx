import {
  ChatBubbleLeftRight,
  Clock,
  PaperPlane,
  Tag,
  User,
} from "@medusajs/icons";
import type { FC } from "react";
import type { MarketingStepType } from "../../types";

const ICON = {
  WAIT: Clock,
  SEND: PaperPlane,
  IF_REPLIED: ChatBubbleLeftRight,
  TAG: Tag,
  HANDOVER: User,
} satisfies Record<MarketingStepType, FC>;

/** One icon per kind of step, in the menu and on the cards. */
export const FlowStepIcon: FC<{
  type: MarketingStepType;
  className?: string;
}> = ({ type, className }) => {
  const Icon = ICON[type];

  return <Icon className={className} />;
};
