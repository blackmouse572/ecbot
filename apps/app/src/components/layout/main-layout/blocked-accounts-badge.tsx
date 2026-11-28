import { useTranslation } from "react-i18next";
import { useNavCounts } from "@/hooks/api/nav-counts";
import { NavCountBadge } from "./nav-count-badge";

export const BlockedAccountsBadge = () => {
  const { t } = useTranslation();
  const { accountsNeedingAttention: count } = useNavCounts();

  return (
    <NavCountBadge
      count={count}
      color="red"
      tooltip={t("app.nav.badges.accounts")}
    />
  );
};
