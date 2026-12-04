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
      formTitle: t("app.menus.user.reportBug.title"),
      messageLabel: t("app.menus.user.reportBug.message"),
      messagePlaceholder: t("app.menus.user.reportBug.placeholder"),
      isRequiredLabel: t("app.menus.user.reportBug.required"),
      addScreenshotButtonLabel: t("app.menus.user.reportBug.addScreenshot"),
      removeScreenshotButtonLabel: t(
        "app.menus.user.reportBug.removeScreenshot",
      ),
      highlightToolText: t("app.menus.user.reportBug.highlight"),
      hideToolText: t("app.menus.user.reportBug.hide"),
      removeHighlightText: t("app.menus.user.reportBug.removeHighlight"),
      confirmButtonLabel: t("app.menus.user.reportBug.confirm"),
      submitButtonLabel: t("app.menus.user.reportBug.submit"),
      cancelButtonLabel: t("app.menus.user.reportBug.cancel"),
      successMessageText: t("app.menus.user.reportBug.success"),
    });

  return (
    <DropdownMenu.Item onClick={handleSelect}>
      <IconBug size={15} stroke={1.5} className="text-ui-fg-subtle mr-2" />
      {t("app.menus.user.reportBug.title")}
    </DropdownMenu.Item>
  );
};
