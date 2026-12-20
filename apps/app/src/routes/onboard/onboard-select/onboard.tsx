import { useResolvedWorkspaceSlug } from "@/hooks/api/workspace";
import { ROUTES } from "@/routes/constants";
import { LogoBoxSpinner } from "@repo/ui/common-components";
import { useState } from "react";
import { Navigate } from "react-router-dom";
import {
  OnboardLayout,
  OnboardTeamForm,
  OnboardWelcomeForm,
} from "./components";
import { OnboardInvitations } from "./components/onboard-invitations/onboard-invitations";
import type { OnboardWelcomeValues } from "./schemas";

export const Onboard = () => {
  const { slug, isLoading } = useResolvedWorkspaceSlug();
  // Once the owner submits, the form navigates into the new workspace
  // itself; the redirect below would otherwise race it to the dashboard.
  const [started, setStarted] = useState(false);
  // Screen 1's answers; once set, screen 2 shows.
  const [shop, setShop] = useState<OnboardWelcomeValues>();

  if (isLoading && !started) {
    return (
      <OnboardLayout>
        <LogoBoxSpinner />
      </OnboardLayout>
    );
  }

  // Already a member of a workspace: go straight to it instead of asking again.
  if (slug && !started) {
    return <Navigate to={`/${slug}/${ROUTES.Dashboard}`} replace />;
  }

  if (shop) {
    return (
      <OnboardLayout>
        <OnboardTeamForm shop={shop} onStart={() => setStarted(true)} />
      </OnboardLayout>
    );
  }

  return (
    <OnboardLayout>
      {/* Invited? Accept first, above the form that creates a workspace. */}
      <div className="mx-auto w-full max-w-[640px]">
        <OnboardInvitations />
      </div>
      <OnboardWelcomeForm onNext={setShop} />
    </OnboardLayout>
  );
};
