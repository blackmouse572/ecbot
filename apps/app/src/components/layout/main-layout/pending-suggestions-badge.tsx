import { useTranslation } from "react-i18next";
import { useNavCounts } from "@/hooks/api/nav-counts";
import { NavCountBadge } from "./nav-count-badge";

export const PendingSuggestionsBadge = () => {
  const { t } = useTranslation();
  const { pendingSuggestions: count } = useNavCounts();

  return (
    <NavCountBadge
      count={count}
      color="blue"
      tooltip={t("app.nav.badges.suggestions")}
    />
  );
};
