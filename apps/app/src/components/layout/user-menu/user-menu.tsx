import {
  CircleHalfSolid,
  EllipsisHorizontal,
  OpenRectArrowOut,
  User as UserIcon,
} from "@medusajs/icons";
import { Avatar, DropdownMenu, Text, clx } from "@medusajs/ui";
import { useTranslation } from "react-i18next";

import { useLogout, useMe, useWorkspace } from "@/hooks/api";
import { useLanguagePreferences } from "@/hooks/use-language-preferences";
import { languages } from "@/i18n/languages";
import type { Language } from "@/i18n/types";
import { enterpriseUserSection } from "@/routes/enterprise.user-section";
import { Skeleton } from "@repo/ui/common-components";
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@repo/ui/components";
import { IconLanguage } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTheme } from "../../../providers/theme-provider";

/** `compact`: only the avatar, for the icon rail; the menu opens beside it
 * and the plan card waits for the full sidebar. */
export const UserMenu = ({ compact = false }: { compact?: boolean }) => {
  const { t } = useTranslation();
  const location = useLocation();
  // Enterprise sections are workspace-scoped — the subscription badge reads the
  // current workspace — and the settings sidebar has no workspace in its URL, so
  // mount them only once a workspace is resolved.
  const { workspace } = useWorkspace();

  const [openMenu, setOpenMenu] = useState(false);

  return (
    <div>
      {workspace &&
        !compact &&
        enterpriseUserSection().map((Section, index) => (
          <Section key={index} />
        ))}
      <DropdownMenu open={openMenu} onOpenChange={setOpenMenu}>
        <UserBadge compact={compact} />
        <DropdownMenu.Content
          side={compact ? "right" : undefined}
          align="end"
          // The language list is portaled outside the menu; picking from it
          // must not count as a click outside.
          onInteractOutside={(e) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest("[data-slot=combobox-content]")) {
              e.preventDefault();
            }
          }}
          className={clx(
            "z-50",
            compact
              ? "w-[220px]"
              : "min-w-[var(--radix-dropdown-menu-trigger-width)] max-w-[var(--radix-dropdown-menu-trigger-width)]",
          )}
        >
          <UserItem />
          <DropdownMenu.Separator />
          <DropdownMenu.Item asChild>
            <Link to="/settings/profile" state={{ from: location.pathname }}>
              <UserIcon className="text-ui-fg-subtle mr-2" />
              {t("app.menus.user.profileSettings")}
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Separator />
          <ThemeToggle />
          <LanguageToggle />
          <DropdownMenu.Separator />
          <Logout />
        </DropdownMenu.Content>
      </DropdownMenu>
    </div>
  );
};

const UserBadge = ({ compact }: { compact: boolean }) => {
  const { user, isPending, isError, error } = useMe();

  const name = user?.name;
  const displayName = name || user?.email;

  const fallback = displayName ? displayName[0].toUpperCase() : null;

  if (isPending) {
    return (
      <div className={clx("p-3", compact && "flex justify-center")}>
        <div
          className={clx(
            "shadow-borders-base flex max-w-[192px] select-none items-center gap-x-2 overflow-hidden rounded-full py-1 pl-1",
            compact ? "pr-1" : "pr-2.5",
          )}
        >
          <Skeleton className="h-5 w-5 rounded-full" />
          {!compact && <Skeleton className="h-[9px] w-[70px]" />}
        </div>
      </div>
    );
  }

  if (isError) {
    throw error;
  }

  return (
    <div className={clx("p-3", compact && "flex justify-center")}>
      <DropdownMenu.Trigger
        disabled={!user}
        aria-label={compact ? (displayName ?? undefined) : undefined}
        className={clx(
          "bg-ui-bg-subtle cursor-pointer rounded-md py-1 pl-0.5 outline-none",
          compact
            ? "pr-0.5"
            : "grid w-full grid-cols-[24px_1fr_15px] items-center gap-2 pr-2",
          "hover:bg-ui-bg-subtle-hover",
          "data-[state=open]:bg-ui-bg-subtle-hover",
          "focus-visible:shadow-borders-focus",
        )}
      >
        <div className="flex size-6 items-center justify-center">
          {fallback ? (
            <Avatar
              size="xsmall"
              fallback={fallback}
              src={user?.photo?.cdnUrl ?? user?.avatar}
            />
          ) : (
            <Skeleton className="h-6 w-6 rounded-full" />
          )}
        </div>
        {!compact && (
          <div className="flex items-center overflow-hidden">
            {displayName ? (
              <Text
                size="xsmall"
                weight="plus"
                leading="compact"
                className="truncate"
              >
                {displayName}
              </Text>
            ) : (
              <Skeleton className="h-[9px] w-[70px]" />
            )}
          </div>
        )}
        {!compact && <EllipsisHorizontal className="text-ui-fg-muted" />}
      </DropdownMenu.Trigger>
    </div>
  );
};

const ThemeToggle = () => {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu.SubMenu>
      <DropdownMenu.SubMenuTrigger className="rounded-md">
        <div className="flex-1 flex items-center">
          <CircleHalfSolid className="text-ui-fg-subtle mr-2" />
          {t("app.menus.user.theme.label")}
        </div>
      </DropdownMenu.SubMenuTrigger>
      <DropdownMenu.SubMenuContent className="min-w-[200px]">
        <DropdownMenu.RadioGroup value={theme} className="[&>div]:pl-8">
          <DropdownMenu.RadioItem
            value="system"
            onClick={(e) => {
              e.preventDefault();
              setTheme("system");
            }}
          >
            {t("app.menus.user.theme.system")}
          </DropdownMenu.RadioItem>
          <DropdownMenu.RadioItem
            value="light"
            onClick={(e) => {
              e.preventDefault();
              setTheme("light");
            }}
          >
            {t("app.menus.user.theme.light")}
          </DropdownMenu.RadioItem>
          <DropdownMenu.RadioItem
            value="dark"
            onClick={(e) => {
              e.preventDefault();
              setTheme("dark");
            }}
          >
            {t("app.menus.user.theme.dark")}
          </DropdownMenu.RadioItem>
        </DropdownMenu.RadioGroup>
      </DropdownMenu.SubMenuContent>
    </DropdownMenu.SubMenu>
  );
};

const LanguageToggle = () => {
  const { t } = useTranslation();
  const { currentLanguage, changeLanguage } = useLanguagePreferences();
  const label = t("app.menus.user.language");
  const selected = languages.find((l) => l.code === currentLanguage) ?? null;

  return (
    <div className="px-2 py-1">
      <Combobox<Language>
        items={languages}
        value={selected}
        onValueChange={(language) => language && changeLanguage(language.code)}
        itemToStringLabel={(language) => language.display_name}
        isItemEqualToValue={(a, b) => a.code === b.code}
      >
        <ComboboxInput
          aria-label={label}
          triggerLabel={label}
          readOnly
          className="h-7"
          startAddon={
            <IconLanguage
              size={15}
              stroke={1.5}
              className="text-ui-fg-subtle"
            />
          }
          // The menu's typeahead and arrow keys would move focus off the field.
          onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()}
        />
        <ComboboxContent>
          <ComboboxList>
            {(language: Language) => (
              <ComboboxItem key={language.code} value={language}>
                {language.display_name}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  );
};

const Logout = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const logout = useLogout();

  const handleLogout = async () => {
    logout();
    navigate("/login");
    queryClient.clear();
  };

  return (
    <DropdownMenu.Item onClick={handleLogout}>
      <div className="flex items-center gap-x-2">
        <OpenRectArrowOut className="text-ui-fg-subtle" />
        <span>{t("app.menus.actions.logout")}</span>
      </div>
    </DropdownMenu.Item>
  );
};

const UserItem = () => {
  const { isPending, user, isError, error } = useMe();

  const loaded = !isPending && !!user;

  if (!loaded) {
    return <div></div>;
  }

  const name = user.name;
  const email = user.email;
  const fallback = name ? name[0].toUpperCase() : email[0].toUpperCase();
  // The uploaded photo wins; otherwise show the avatar the API already
  // generated (or the one the provider returned).
  const avatar = user.photo?.cdnUrl ?? user.avatar;

  if (isError) {
    throw error;
  }

  return (
    <div className="flex items-center gap-x-3 overflow-hidden px-2 py-1">
      <Avatar
        size="small"
        variant="rounded"
        src={avatar || undefined}
        fallback={fallback}
      />
      <div className="block w-full min-w-0 max-w-[187px] overflow-hidden whitespace-nowrap">
        <Text
          size="small"
          weight="plus"
          leading="compact"
          className="overflow-hidden text-ellipsis whitespace-nowrap"
        >
          {name || email}
        </Text>
        {!!name && (
          <Text
            size="xsmall"
            leading="compact"
            className="text-ui-fg-subtle overflow-hidden text-ellipsis whitespace-nowrap"
          >
            {email}
          </Text>
        )}
      </div>
    </div>
  );
};
