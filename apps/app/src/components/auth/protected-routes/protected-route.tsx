import { AnalyticsIdentity } from "@/analytics/analytics-identity";
import { ErrorTrackingIdentity } from "@/modules/error-tracking";
import { TermsAcceptancePrompt } from "@/components/auth/terms-acceptance-prompt/terms-acceptance-prompt";
import { ImpersonationBanner } from "@/components/layout/impersonation-banner";
import { useWorkspaceList } from "@/hooks/api/workspace";
import { useAiSetupRequired } from "@/hooks/use-ai-setup-required";
import {
  loginRedirectPath,
  useAuthToken,
  useRefreshTokenEffect,
  useUserAbility,
} from "@/modules/auth";
import { ROUTES } from "@/routes";
import { AbilityProvider, type AppAbility } from "@repo/auth";
import {
  NavAccessProvider,
  SidebarProvider,
  type NavAbility,
} from "@repo/ui/layout";
import { useCallback } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { LogoBoxSpinner } from "@repo/ui/common-components";
// import { SearchProvider } from "../../../providers/search-provider";
// Paths a signed-in user with no workspace may still open: onboarding, and the
// account settings (so they can change their password or delete the account).
const ignorePaths = [
  ROUTES.SetupAi,
  ROUTES.Onboard,
  ROUTES.OnboardJoin,
  ...[
    ROUTES.Profile,
    ROUTES.ChangePassword,
    ROUTES.Sessions,
    ROUTES.Preferences,
  ].map((path) => `${ROUTES.Settings}/${path}`),
] as string[];
export const ProtectedRoute = () => {
  const token = useAuthToken();
  const { workspaces, isLoading } = useWorkspaceList();
  const location = useLocation();
  const ability = useUserAbility();
  const aiSetup = useAiSetupRequired();
  const can = useCallback(
    // NavAbility is plain strings (@repo/ui can't import @repo/auth's enums).
    ({ action, subject }: NavAbility) =>
      ability.can(
        action as Parameters<AppAbility["can"]>[0],
        subject as Parameters<AppAbility["can"]>[1],
      ),
    [ability],
  );

  useRefreshTokenEffect();

  if (!token) {
    return <Navigate to={loginRedirectPath(location)} replace />;
  }

  if (isLoading || aiSetup.isLoading) {
    return <LogoBoxSpinner />;
  }

  // A self-hosted server's owner adds an AI provider first: nothing else
  // works until the AI can reply.
  if (aiSetup.required && !location.pathname.startsWith(`/${ROUTES.SetupAi}`)) {
    return <Navigate to={`/${ROUTES.SetupAi}`} replace />;
  }

  // if (
  //   workspaces.length > 0 &&
  //   location.pathname.startsWith(`/${ROUTES.Onboard}`)
  // ) {
  //   return (
  //     <Navigate
  //       to={["/", workspaces[0].slug, "/", ROUTES.Dashboard].join("")}
  //       replace
  //     />
  //   );
  // }

  // If dont have workspace and do not start with ignore path, redirect to onboard
  if (
    workspaces.length === 0 &&
    !ignorePaths.some((path) => location.pathname.startsWith(`/${path}`))
  ) {
    return <Navigate to={"/" + ROUTES.Onboard} replace />;
  }

  return (
    <SidebarProvider>
      <AbilityProvider ability={ability}>
        <NavAccessProvider can={can}>
          {/* <SearchProvider> */}
          <Outlet />
          {/* </SearchProvider> */}
          {/* Mounted here, not in a layout, so it also covers /onboard/* and
              /join, which render outside MainLayout. */}
          <ImpersonationBanner />
          <TermsAcceptancePrompt />
          <AnalyticsIdentity />
          <ErrorTrackingIdentity />
        </NavAccessProvider>
      </AbilityProvider>
    </SidebarProvider>
  );
};
