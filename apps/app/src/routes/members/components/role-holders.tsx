import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";

type Props = {
  roleId: string;
  count?: number;
  /** In a list row, which is a link itself: a button that opens Đội ngũ. */
  inRow?: boolean;
};

const LINK_CLASS =
  "txt-compact-small text-ui-fg-interactive hover:text-ui-fg-interactive-hover outline-none focus-visible:underline";

/** "N người", opening Đội ngũ filtered to the role, or "Chưa ai". */
export const RoleHolders: FC<Props> = ({ roleId, count, inRow }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspaceSlug } = useWorkspaceParams();

  if (!count) {
    return (
      <span className="txt-compact-small text-ui-fg-muted">
        {t("roles.holders.none")}
      </span>
    );
  }

  const to = `/${workspaceSlug}/${ROUTES.Settings}/${ROUTES.WorkspaceMember}?role=${roleId}`;
  const label = t("roles.holders.count", { count });

  if (inRow) {
    return (
      <button
        type="button"
        className={LINK_CLASS}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          navigate(to);
        }}
      >
        {label}
      </button>
    );
  }

  return (
    <Link to={to} className={LINK_CLASS}>
      {label}
    </Link>
  );
};
