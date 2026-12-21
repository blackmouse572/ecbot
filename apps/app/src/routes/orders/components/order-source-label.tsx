import type { OrderGetResponseDto } from "@/hooks/api/orders";
import {
  IconFileSpreadsheet,
  IconMessageCircle,
  IconPencil,
  IconRobot,
} from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

const SOURCE_ICON = {
  BOT: IconRobot,
  CHAT: IconMessageCircle,
  MANUAL: IconPencil,
  IMPORT: IconFileSpreadsheet,
} as const satisfies Record<OrderGetResponseDto["source"], unknown>;

type Props = { source: OrderGetResponseDto["source"] };

/** Đã chốt's Nguồn: who wrote the order down (Bot chốt, Ecbot đọc chat, ...). */
export const OrderSourceLabel: FC<Props> = ({ source }) => {
  const { t } = useTranslation();
  const Icon = SOURCE_ICON[source];

  return (
    <span className="txt-compact-small text-ui-fg-subtle inline-flex items-center gap-x-1.5 whitespace-nowrap">
      <Icon size={15} stroke={1.5} className="shrink-0" />
      {t(`orders.source.${source}`)}
    </span>
  );
};
