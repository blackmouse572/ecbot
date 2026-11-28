import { useTranslation } from "react-i18next";
import { usePausedConversationsCount } from "@/hooks/api/conversations";
import { NavCountBadge } from "./nav-count-badge";

export const PausedConversationsBadge = () => {
  const { t } = useTranslation();
  const count = usePausedConversationsCount();

  return (
    <NavCountBadge
      count={count}
      color="orange"
      tooltip={t("app.nav.badges.conversations")}
    />
  );
};
