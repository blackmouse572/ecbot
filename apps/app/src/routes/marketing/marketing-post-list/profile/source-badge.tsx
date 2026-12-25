import type { MarketingProfileSource } from "@/hooks/api/marketing-profile";
import { Badge } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { MARKETING_PROFILE_SOURCE_COLOR } from "../../constants";

type Props = { source: MarketingProfileSource };

/** Bạn nhập, Từ dữ liệu or AI đoán: who stands behind a profile line. */
export const SourceBadge: FC<Props> = ({ source }) => {
  const { t } = useTranslation();
  return (
    <Badge size="2xsmall" color={MARKETING_PROFILE_SOURCE_COLOR[source]}>
      {t(`marketing.profile.source.${source}`)}
    </Badge>
  );
};
