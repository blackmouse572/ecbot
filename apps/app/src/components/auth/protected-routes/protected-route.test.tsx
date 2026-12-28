import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { PropsWithChildren } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const authToken = { current: null as string | null };
const aiSetup = { isLoading: false, required: false, applies: false };
vi.mock("@/hooks/use-ai-setup-required", () => ({
  useAiSetupRequired: () => aiSetup,
}));
vi.mock("@/analytics/analytics-identity", () => ({
  AnalyticsIdentity: () => null,
}));
vi.mock("@/modules/error-tracking", () => ({
  ErrorTrackingIdentity: () => null,
}));
vi.mock("@/components/layout/impersonation-banner", () => ({
  ImpersonationBanner: () => <p>impersonation-banner</p>,
}));
vi.mock(
  "@/components/auth/terms-acceptance-prompt/terms-acceptance-prompt",
  () => ({ TermsAcceptancePrompt: () => null }),
);
vi.mock("@repo/ui/layout", () => ({
  SidebarProvider: ({ children }: PropsWithChildren) => <>{children}</>,
  NavAccessProvider: ({ children }: PropsWithChildren) => <>{children}</>,
}));
vi.mock("@repo/auth", () => ({
  AbilityProvider: ({ children }: PropsWithChildren) => <>{children}</>,
}));
vi.mock("@/hooks/api/workspace", () => ({
  useWorkspaceList: () => ({ workspaces: [], isLoading: false }),
}));
vi.mock("@/modules/auth", async () => ({
  ...(await vi.importActual<typeof import("@/modules/auth/login-redirect")>(
    "@/modules/auth/login-redirect",
  )),
  useAuthToken: () => authToken.current,
  useRefreshTokenEffect: () => {},
  useUserAbility: () => ({ can: () => false }),
}));

import { ProtectedRoute } from "./protected-route";

const LoginProbe = () => {
  const location = useLocation();
  return <p>{new URLSearchParams(location.search).get("redirect")}</p>;
};

describe("ProtectedRoute", () => {
  beforeEach(() => {
    authToken.current = null;
    Object.assign(aiSetup, {
      isLoading: false,
      required: false,
      applies: false,
    });
  });

  it("sends a logged-out invite link to login with its token kept", () => {
    render(
      <MemoryRouter initialEntries={["/join?tokens=a.b.c"]}>
        <Routes>
          <Route path="/login" element={<LoginProbe />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/join" element={<p>join</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("/join?tokens=a.b.c")).toBeInTheDocument();
  });

  it("shows the impersonation banner on onboard routes too", () => {
    authToken.current = "token";
    render(
      <MemoryRouter initialEntries={["/onboard"]}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/onboard" element={<p>onboard</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("onboard")).toBeInTheDocument();
    expect(screen.getByText("impersonation-banner")).toBeInTheDocument();
  });

  it.each([
    "/settings/profile",
    "/settings/change-password",
    "/settings/sessions",
    "/settings/preferences",
  ])("lets a user with no workspace open %s", (path) => {
    authToken.current = "token";
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/onboard" element={<p>onboard</p>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/settings/*" element={<p>settings</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("settings")).toBeInTheDocument();
  });

  it("still sends a user with no workspace from workspace settings to onboard", () => {
    authToken.current = "token";
    render(
      <MemoryRouter initialEntries={["/settings/subscription"]}>
        <Routes>
          <Route path="/onboard" element={<p>onboard</p>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/settings/*" element={<p>settings</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("onboard")).toBeInTheDocument();
  });

  it("sends a new server owner to the AI step before onboarding", () => {
    authToken.current = "token";
    Object.assign(aiSetup, { required: true, applies: true });
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/onboard" element={<p>onboard</p>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<p>home</p>} />
            <Route path="/setup/ai" element={<p>ai step</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("ai step")).toBeInTheDocument();
  });

  it("lets a user with no workspace stay on the AI step", () => {
    authToken.current = "token";
    Object.assign(aiSetup, { required: true, applies: true });
    render(
      <MemoryRouter initialEntries={["/setup/ai"]}>
        <Routes>
          <Route path="/onboard" element={<p>onboard</p>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/setup/ai" element={<p>ai step</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("ai step")).toBeInTheDocument();
  });
});
