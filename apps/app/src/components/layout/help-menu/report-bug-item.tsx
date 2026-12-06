import { bugReportAvailable, openBugReport } from "@/modules/error-tracking";
import { DropdownMenu } from "@medusajs/ui";
import { IconBug } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

/** Opens Sentry's bug report form. Hidden when Sentry is not configured. */
export const ReportBugItem: FC = () => {
  const { t } = useTranslation();
  if (!bugReportAvailable()) return null;

  const handleSelect = () =>
    void openBugReport({
      formTitle: t("app.menus.help.reportBug.title"),
      messageLabel: t("app.menus.help.reportBug.message"),
      messagePlaceholder: t("app.menus.help.reportBug.placeholder"),
      isRequiredLabel: t("app.menus.help.reportBug.required"),
      addScreenshotButtonLabel: t("app.menus.help.reportBug.addScreenshot"),
      removeScreenshotButtonLabel: t(
        "app.menus.help.reportBug.removeScreenshot",
      ),
      highlightToolText: t("app.menus.help.reportBug.highlight"),
      hideToolText: t("app.menus.help.reportBug.hide"),
      removeHighlightText: t("app.menus.help.reportBug.removeHighlight"),
      confirmButtonLabel: t("app.menus.help.reportBug.confirm"),
      submitButtonLabel: t("app.menus.help.reportBug.submit"),
      cancelButtonLabel: t("app.menus.help.reportBug.cancel"),
      successMessageText: t("app.menus.help.reportBug.success"),
    });

  return (
    <DropdownMenu.Item onClick={handleSelect}>
      <IconBug size={15} stroke={1.5} className="text-ui-fg-subtle mr-2" />
      {t("app.menus.help.reportBug.title")}
    </DropdownMenu.Item>
  );
};
