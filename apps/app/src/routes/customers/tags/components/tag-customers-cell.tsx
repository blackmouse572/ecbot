import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

type Props = { tagId: string; count?: number };

/** "N khách", opening Khách hàng filtered to the tag, or "Chưa có". */
export const TagCustomersCell: FC<Props> = ({ tagId, count }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();

  if (!count) {
    return (
      <span className="text-ui-fg-muted">
        {t("settings.customerTags.customers.none")}
      </span>
    );
  }
  return (
    <Link
      to={`/${workspaceSlug}/${ROUTES.Customers}?tag=${tagId}`}
      className="text-ui-fg-interactive hover:text-ui-fg-interactive-hover outline-none focus-visible:underline"
    >
      {t("settings.customerTags.customers.count", { count })}
    </Link>
  );
};
