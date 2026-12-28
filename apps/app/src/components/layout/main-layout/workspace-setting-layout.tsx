import { ArrowUturnLeft } from "@medusajs/icons";
import { clx, Divider, Text } from "@medusajs/ui";
import {
  LogoBoxSpinner,
  SidebarCollapsibleSection,
} from "@repo/ui/common-components";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useLocation } from "react-router-dom";

import { useEnsureWorkspace, useWorkspaceList } from "@/hooks/api/workspace";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useWorkspaceAbilities } from "@/modules/auth";
import { ROUTES } from "@/routes";
import { enterpriseSettingsNavItems } from "@/routes/enterprise.settings";

import { type INavItem, NavItem, Shell } from "@repo/ui/layout";
import { UserMenu } from "../user-menu";
import { TopbarActions } from "../topbar-actions/topbar-actions";
import { WorkspaceSwitcher } from "../workspace-switcher";
import { PendingTeamBadge } from "./pending-team-badge";
import { WorkspaceLoadFailed } from "./workspace-load-failed";
import { WorkspaceNotFound } from "./workspace-not-found";
import { WorkspaceSuspended } from "./workspace-suspended";

export const WorkspaceSettingsLayout = () => {
  const { t } = useTranslation();
  const {
    loadFailed,
    retry,
    workspace,
    isLoading,
    hasWorkspaces,
    isNotFound,
    isSuspended,
  } = useEnsureWorkspace();
  const { workspaces } = useWorkspaceList();
  const { workspaceSlug } = useWorkspaceParams();

  if (isLoading) {
    return <LogoBoxSpinner />;
  }

  if (!hasWorkspaces) {
    return <Navigate to={ROUTES.Onboard} replace />;
  }

  // Same order as MainLayout: no settings page runs against a workspace
  // that did not load.
  if (isSuspended) {
    return (
      <WorkspaceSuspended workspaces={workspaces} currentSlug={workspaceSlug} />
    );
  }

  if (isNotFound) {
    return <WorkspaceNotFound workspaces={workspaces} />;
  }

  // Still no workspace (a stale session mid-redirect to /login): stay on the
  // loading state, since the pages under the shell all assume a workspace.
  if (loadFailed) {
    return <WorkspaceLoadFailed onRetry={() => void retry()} />;
  }

  if (!workspace) {
    return <LogoBoxSpinner />;
  }

  return (
    <Shell
      mobileNavLabels={{
        title: t("app.nav.accessibility.title"),
        description: t("app.nav.accessibility.description"),
      }}
      topbarActions={<TopbarActions />}
    >
      <WorkspaceSettingsSidebar />
    </Shell>
  );
};

const useWorkspaceSettingsRoutes = (): INavItem[] => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const base = `/${workspaceSlug}/${ROUTES.Settings}`;

  return useMemo(
    () => [
      {
        label: t("settings.general"),
        to: `${base}/${ROUTES.Workspace}`,
      },
      {
        label: t("app.nav.members.header"),
        to: `${base}/${ROUTES.WorkspaceMember}`,
        // Invitations and join requests now sit on top of the Đội ngũ page.
        badge: <PendingTeamBadge />,
      },
      {
        label: t("app.nav.roles.header"),
        to: `${base}/${ROUTES.WorkspaceRoles}`,
      },
      ...enterpriseSettingsNavItems({ t, baseUrl: base }),
    ],
    [t, base],
  );
};

const useApiKeyRoutes = (): INavItem[] => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const base = `/${workspaceSlug}/${ROUTES.Settings}`;

  return useMemo(
    () => [
      {
        label: t("settings.clientCredentials.title"),
        to: `${base}/${ROUTES.ClientCredentials}`,
      },
    ],
    [t, base],
  );
};

/**
 * Máy chủ này: settings for the whole self-hosted server, so superadmins
 * only, and never on hosted Ecbot (its admin app owns these).
 */
const useServerRoutes = (): INavItem[] => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { isSuperAdmin } = useWorkspaceAbilities();
  const base = `/${workspaceSlug}/${ROUTES.Settings}`;
  const isOpenEdition = import.meta.env.VITE_ECCHO_EDITION !== "enterprise";

  return useMemo(
    () =>
      isOpenEdition && isSuperAdmin
        ? [
            {
              label: t("settings.server.access.title"),
              to: `${base}/${ROUTES.ServerAccess}`,
            },
            {
              label: t("settings.server.ai.title"),
              to: `${base}/${ROUTES.ServerAi}`,
            },
          ]
        : [],
    [t, base, isOpenEdition, isSuperAdmin],
  );
};

const WorkspaceSettingsSidebar = () => {
  const { t } = useTranslation();
  const workspaceRoutes = useWorkspaceSettingsRoutes();
  const apiKeyRoutes = useApiKeyRoutes();
  const serverRoutes = useServerRoutes();

  return (
    <aside className="relative flex flex-1 flex-col justify-between overflow-y-auto">
      <div className="bg-ui-bg-subtle sticky top-0">
        <WorkspaceSettingsHeader />
        <div className="flex items-center justify-center px-3">
          <Divider variant="dashed" />
        </div>
      </div>
      <div className="flex flex-1 flex-col">
        <div className="flex flex-1 flex-col overflow-y-auto">
          <Text
            size="xsmall"
            weight="plus"
            leading="compact"
            className="text-ui-fg-muted px-5 pt-4"
          >
            {t("app.nav.main.storeSettings")}
          </Text>
          {/* One heading: "Cài đặt workspace" above already names this group. */}
          <nav className="flex flex-col gap-y-0.5 py-3">
            {workspaceRoutes.map((setting) => (
              <NavItem key={setting.to} type="setting" {...setting} />
            ))}
          </nav>
          <div className="flex items-center justify-center px-3">
            <Divider variant="dashed" />
          </div>
          <SidebarCollapsibleSection label={t("settings.developers")}>
            <nav className="flex flex-col gap-y-0.5">
              {apiKeyRoutes.map((setting) => (
                <NavItem key={setting.to} type="setting" {...setting} />
              ))}
            </nav>
          </SidebarCollapsibleSection>
          {serverRoutes.length > 0 && (
            <>
              <div className="flex items-center justify-center px-3">
                <Divider variant="dashed" />
              </div>
              <SidebarCollapsibleSection label={t("settings.server.section")}>
                <nav className="flex flex-col gap-y-0.5">
                  {serverRoutes.map((setting) => (
                    <NavItem key={setting.to} type="setting" {...setting} />
                  ))}
                </nav>
              </SidebarCollapsibleSection>
            </>
          )}
        </div>
        <div className="bg-ui-bg-subtle sticky bottom-0">
          <UserSection />
        </div>
      </div>
    </aside>
  );
};

/** The workspace switcher, then a link back to where the user came from. */
export const WorkspaceSettingsHeader = () => {
  const [from, setFrom] = useState<string | undefined>(undefined);
  const { t } = useTranslation();
  const location = useLocation();
  const { workspaceSlug } = useWorkspaceParams();
  const { workspace } = useEnsureWorkspace();
  const { workspaces } = useWorkspaceList();

  const dashboard = `/${workspaceSlug}/${ROUTES.Dashboard}`;

  useEffect(() => {
    const state = location.state?.from as string | undefined;
    // A `from` pointing back into workspace settings, or into another
    // workspace, would loop the back button inside this layout instead of
    // exiting it.
    setFrom(
      state &&
        state.startsWith(`/${workspaceSlug}/`) &&
        !state.startsWith(`/${workspaceSlug}/${ROUTES.Settings}`)
        ? state
        : undefined,
    );
  }, [location, workspaceSlug]);

  return (
    <div className="bg-ui-bg-subtle">
      {workspace && (
        <WorkspaceSwitcher workspace={workspace} workspaces={workspaces} />
      )}
      <div className="px-3 pb-3">
        <Link
          to={from ?? dashboard}
          replace
          className={clx(
            "bg-ui-bg-subtle transition-fg flex items-center rounded-md outline-none",
            "hover:bg-ui-bg-subtle-hover",
            "focus-visible:shadow-borders-focus",
          )}
        >
          <div className="flex min-w-0 items-center gap-x-2.5 px-2 py-1">
            <ArrowUturnLeft className="text-ui-fg-subtle shrink-0" />
            <Text
              leading="compact"
              weight="plus"
              size="small"
              className="truncate"
            >
              {workspace ? t("settings.back") : t("app.nav.settings.header")}
            </Text>
          </div>
        </Link>
      </div>
    </div>
  );
};

const UserSection = () => {
  return (
    <div>
      <div className="px-3">
        <Divider variant="dashed" />
      </div>
      <UserMenu />
    </div>
  );
};
