import type { MarketingSendListResponseDto } from "@/hooks/api/marketing-sends";
import { Badge } from "@medusajs/ui";
import { IconAdjustmentsHorizontal } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { StageTag } from "../components/stage-tag";
import { TODO_STAGE } from "../constants";

/** Who a send goes to: its stage, or Tùy chỉnh for picked conditions. */
export const SendAudience: FC<Pick<MarketingSendListResponseDto, "preset">> = ({
  preset,
}) => {
  const { t } = useTranslation();

  return preset ? (
    <StageTag stage={TODO_STAGE[preset]} />
  ) : (
    <Badge
      size="2xsmall"
      rounded="full"
      color="grey"
      className="gap-x-1 whitespace-nowrap"
    >
      <IconAdjustmentsHorizontal className="size-3" />
      {t("marketing.sends.audienceCustom")}
    </Badge>
  );
};
