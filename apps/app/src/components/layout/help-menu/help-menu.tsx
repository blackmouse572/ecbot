import { BookOpen, QuestionMarkCircle, Sparkles } from "@medusajs/icons";
import { DropdownMenu, IconButton } from "@medusajs/ui";
import { useTranslation } from "react-i18next";

import { docsHomeUrl, docsUrl } from "@/libs/docs-url";
import { enterpriseHelpMenuItems } from "@/routes/enterprise.help-menu-items";
import { ReportBugItem } from "./report-bug-item";

/**
 * The topbar's help menu: the documentation, the guide for connecting an AI
 * assistant to the workspace, bug reports and enterprise help items.
 */
export const HelpMenu = () => {
  const { t, i18n } = useTranslation();

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger asChild>
        <IconButton
          variant="transparent"
          size="small"
          aria-label={t("app.menus.help.title")}
        >
          <QuestionMarkCircle className="text-ui-fg-muted" />
        </IconButton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content className="min-w-[220px]">
        <DropdownMenu.Item asChild>
          <a href={docsHomeUrl(i18n.language)} target="_blank" rel="noreferrer">
            <BookOpen className="text-ui-fg-subtle mr-2" />
            {t("app.menus.help.documentation")}
          </a>
        </DropdownMenu.Item>
        <DropdownMenu.Item asChild>
          <a
            href={docsUrl("dev/mcp", i18n.language)}
            target="_blank"
            rel="noreferrer"
          >
            <Sparkles className="text-ui-fg-subtle mr-2" />
            {t("app.menus.help.connectAi")}
          </a>
        </DropdownMenu.Item>
        <ReportBugItem />
        {enterpriseHelpMenuItems().map((Item, index) => (
          <Item key={index} />
        ))}
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};
