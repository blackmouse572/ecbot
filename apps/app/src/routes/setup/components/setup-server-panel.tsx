import { StatusBadge } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { SETUP_PANEL_ROWS, type SetupPanelRowKey } from "../constants";
import { SetupPanel } from "./setup-panel";

type SetupServerPanelProps = {
  emailEnabled: boolean;
  className?: string;
};

/** What the owner sets up now and what can wait, beside the setup form. */
export const SetupServerPanel: FC<SetupServerPanelProps> = ({
  emailEnabled,
  className,
}) => {
  const { t } = useTranslation(undefined, { keyPrefix: "app.setup.panel" });

  const badge = (key: SetupPanelRowKey) => {
    if (key === "account") {
      return <StatusBadge color="blue">{t("now")}</StatusBadge>;
    }
    if (key === "email" && emailEnabled) {
      return <StatusBadge color="green">{t("ready")}</StatusBadge>;
    }
    return <StatusBadge color="grey">{t("later")}</StatusBadge>;
  };

  return (
    <SetupPanel
      title={t("title")}
      description={t("description")}
      className={className}
      rows={SETUP_PANEL_ROWS.map(({ key, Icon }) => ({
        key,
        Icon,
        title: t(`rows.${key}.title`),
        description: t(`rows.${key}.description`),
        badge: badge(key),
      }))}
    />
  );
};
