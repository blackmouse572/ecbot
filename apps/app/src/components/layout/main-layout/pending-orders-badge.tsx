import { useTranslation } from "react-i18next";
import { useNavCounts } from "@/hooks/api/nav-counts";
import { NavCountBadge } from "./nav-count-badge";

export const PendingOrdersBadge = () => {
  const { t } = useTranslation();
  const { pendingOrders: count } = useNavCounts();

  return (
    <NavCountBadge
      count={count}
      color="orange"
      tooltip={t("app.nav.badges.orders")}
    />
  );
};
