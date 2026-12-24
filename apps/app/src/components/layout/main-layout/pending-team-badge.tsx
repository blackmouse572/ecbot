import { usePendingTeam } from "@/routes/members/hooks/use-pending-team";
import { useTranslation } from "react-i18next";
import { NavCountBadge } from "./nav-count-badge";

/** Đội ngũ in the settings sidebar: how many invitations and requests wait. */
export const PendingTeamBadge = () => {
  const { t } = useTranslation();
  const { count } = usePendingTeam();

  return (
    <NavCountBadge
      count={count}
      color="grey"
      tooltip={t("members.pending.badge")}
    />
  );
};
