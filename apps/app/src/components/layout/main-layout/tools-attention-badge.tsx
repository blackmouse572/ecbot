import { useTranslation } from "react-i18next";
import { useNavCounts } from "@/hooks/api/nav-counts";
import { NavCountBadge } from "./nav-count-badge";

export const ToolsAttentionBadge = () => {
  const { t } = useTranslation();
  const { toolsNeedingAttention: count } = useNavCounts();

  return (
    <NavCountBadge
      count={count}
      color="orange"
      tooltip={t("app.nav.badges.tools")}
    />
  );
};
