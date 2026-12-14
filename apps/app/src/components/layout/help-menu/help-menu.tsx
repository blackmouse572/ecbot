import { BookOpen, QuestionMarkCircle, Sparkles } from "@medusajs/icons";
import { DropdownMenu, IconButton } from "@medusajs/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  ChangelogDialog,
  ChangelogMenuItem,
  useChangelog,
} from "@/components/changelog";
import { docsHomeUrl, docsUrl } from "@/libs/docs-url";
import { enterpriseHelpMenuItems } from "@/routes/enterprise.help-menu-items";
import { ReportBugItem } from "./report-bug-item";

/**
 * The topbar's help menu: what's new (a dot on the button while unread), the
 * documentation, the guide for connecting an AI
 * assistant to the workspace, bug reports and enterprise help items.
 */
export const HelpMenu = () => {
  const { t, i18n } = useTranslation();
  const { unread, markSeen } = useChangelog();
  const [changelogOpen, setChangelogOpen] = useState(false);
  const hasUnread = unread.size > 0;

  return (
    <>
      <DropdownMenu>
        <DropdownMenu.Trigger asChild>
          <IconButton
            variant="transparent"
            size="small"
            aria-label={t("app.menus.help.title")}
            className="relative"
          >
            <QuestionMarkCircle className="text-ui-fg-muted" />
            {hasUnread && (
              <span className="bg-ui-fg-interactive ring-ui-bg-base absolute top-1 right-1 size-1.5 rounded-full ring-2" />
            )}
          </IconButton>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content className="min-w-[220px]">
          <ChangelogMenuItem
            unread={hasUnread}
            onSelect={() => setChangelogOpen(true)}
          />
          <DropdownMenu.Separator />
          <DropdownMenu.Item asChild>
            <a
              href={docsHomeUrl(i18n.language)}
              target="_blank"
              rel="noreferrer"
            >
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
      <ChangelogDialog
        open={changelogOpen}
        onClose={() => {
          markSeen();
          setChangelogOpen(false);
        }}
      />
    </>
  );
};
