import { IconGift } from "@tabler/icons-react";
import { DropdownMenu } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

interface ChangelogMenuItemProps {
  unread: boolean;
  onSelect: () => void;
}

/** "What's new" in the Help menu, with a dot while something is unread. The
 * dialog lives outside the menu, which unmounts its items when it closes. */
export const ChangelogMenuItem: FC<ChangelogMenuItemProps> = ({
  unread,
  onSelect,
}) => {
  const { t } = useTranslation();

  return (
    <DropdownMenu.Item onClick={onSelect}>
      <IconGift size={15} stroke={1.5} className="text-ui-fg-subtle mr-2" />
      {t("app.menus.help.changelog")}
      {unread && (
        <span
          role="img"
          aria-label={t("changelog.unread")}
          className="bg-ui-fg-interactive ml-auto size-1.5 rounded-full"
        />
      )}
    </DropdownMenu.Item>
  );
};
