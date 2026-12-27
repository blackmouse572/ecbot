import { useSignInWithEmailPass } from "@/hooks/api/auth";
import { useInstance, useInstanceSetup } from "@/hooks/api/instance";
import { readApiError } from "@/libs/api-error";
import { loginRedirectTarget, useAuth } from "@/modules/auth";
import { ROUTES } from "@/routes/constants";
import { toast } from "@medusajs/ui";
import { CircularLoading } from "@repo/ui/common-components";
import { useTranslation } from "react-i18next";
import { Navigate, useNavigate } from "react-router-dom";
import { SetupForm } from "./components/setup-form";
import { SetupServerPanel } from "./components/setup-server-panel";
import type { TSetupSchema } from "./schemas";

/**
 * First run of a self-hosted server: the first visitor creates the admin
 * account. Once any account exists the API refuses and this page sends
 * everyone to sign-in.
 */
function SetupPage() {
  const { t } = useTranslation(undefined, { keyPrefix: "app.setup" });
  const navigate = useNavigate();
  const [token, setAuth] = useAuth();
  const { instance, isLoading } = useInstance();
  const setup = useInstanceSetup();
  const signIn = useSignInWithEmailPass();

  if (isLoading) {
    return <CircularLoading />;
  }

  if (!instance.setupRequired && !setup.isSuccess) {
    return <Navigate to={token ? "/" : `/${ROUTES.Login}`} replace />;
  }

  const onSubmit = async (values: TSetupSchema) => {
    try {
      await setup.mutateAsync(values);
    } catch (error) {
      toast.error(readApiError(error).message ?? t("errors.failed"));
      return;
    }

    try {
      const login = await signIn.mutateAsync({
        email: values.email,
        password: values.password,
        rememberMe: true,
      });
      if (!("accessToken" in login)) throw new Error("no access token");
      setAuth(login.accessToken);
      navigate(loginRedirectTarget(null), { replace: true });
    } catch {
      // The account exists: signing in by hand still works.
      navigate(`/${ROUTES.Login}`, { replace: true });
    }
  };

  return (
    <div className="bg-ui-bg-subtle flex h-screen w-screen items-center gap-x-4 p-4">
      <div className="flex h-full flex-1 flex-col items-center justify-center overflow-y-auto">
        <div className="flex w-[280px] flex-col items-center gap-y-6">
          <div className="flex flex-col items-center gap-y-4 text-center">
            <div className="bg-ui-button-neutral shadow-buttons-neutral after:button-neutral-gradient relative flex size-8 shrink-0 items-center justify-center rounded-lg after:inset-0 after:content-['']">
              <img
                src="/favicon/favicon.svg"
                alt="Ecbot"
                width={32}
                height={32}
                className="size-5"
              />
            </div>
            <div className="flex flex-col gap-y-1">
              <h1 className="text-ui-fg-base animate-text-rise text-base font-medium leading-normal">
                {t("title")}
              </h1>
              <p className="txt-compact-xsmall-plus text-ui-fg-muted animate-text-rise-late">
                {t("description")}
              </p>
            </div>
          </div>
          <SetupForm
            isBusy={setup.isPending || signIn.isPending}
            onSubmit={onSubmit}
          />
        </div>
      </div>
      <SetupServerPanel
        emailEnabled={instance.emailEnabled}
        className="hidden lg:flex"
      />
    </div>
  );
}

export { SetupPage };
