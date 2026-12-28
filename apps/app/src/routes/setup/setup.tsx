import { useSignInWithEmailPass } from "@/hooks/api/auth";
import { useInstance, useInstanceSetup } from "@/hooks/api/instance";
import { readApiError } from "@/libs/api-error";
import { useAuth } from "@/modules/auth";
import { ROUTES } from "@/routes/constants";
import { toast } from "@medusajs/ui";
import { CircularLoading } from "@repo/ui/common-components";
import { useTranslation } from "react-i18next";
import { Navigate, useNavigate } from "react-router-dom";
import { SetupForm } from "./components/setup-form";
import { SetupLayout } from "./components/setup-layout";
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
      navigate(`/${ROUTES.SetupAi}`, { replace: true });
    } catch {
      // The account exists: signing in by hand still works.
      navigate(`/${ROUTES.Login}`, { replace: true });
    }
  };

  return (
    <SetupLayout
      step={1}
      title={t("title")}
      description={t("description")}
      panel={
        <SetupServerPanel
          emailEnabled={instance.emailEnabled}
          className="hidden lg:flex"
        />
      }
    >
      <div className="w-[280px] max-w-full">
        <SetupForm
          isBusy={setup.isPending || signIn.isPending}
          onSubmit={onSubmit}
        />
      </div>
    </SetupLayout>
  );
}

export { SetupPage };
