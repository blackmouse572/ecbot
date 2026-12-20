import { BellAlertDone } from "@medusajs/icons";
import { NoRecords } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

export const NotificationEmptyState: FC = () => {
  const { t } = useTranslation();

  return (
    <NoRecords
      size="small"
      className="py-8"
      icon={<BellAlertDone />}
      title={t("app.menus.notifications.empty")}
      message={t("app.menus.notifications.emptyHint")}
    />
  );
};
