import { LinkButton } from "@/components/common";
import {
  USER_BLOCKED_FORBIDDEN_STATUS_CODE,
  USER_EMAIL_NOT_VERIFIED_STATUS_CODE,
  useSignInWithEmailPass,
} from "@/hooks/api/auth";
import { isMfaChallenge } from "@/hooks/api/mfa";
import { useAuth } from "@/modules/auth";
import {
  loginRedirectTarget,
  withRedirect,
} from "@/modules/auth/login-redirect";
import { ROUTES } from "@/routes";
import { ENTER_BLOCK } from "@/libs/motion";
import { Button, Checkbox, clx, Label, toast, usePrompt } from "@medusajs/ui";
import { LoginForm } from "@repo/auth/components";
import { useId, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { SocialLogin } from "../components/social-login";
import DevQuickLoginPanel from "./dev-quick-login";
import { LoginMfaStep } from "./login-mfa-step";

const LOGIN_FORM_ID = "login-form";

// Imported up front, not lazily: it is a few badges, and arriving after the
// first paint made the centered card jump. `DEV` is false in a production
// build, so the bundler drops the import there.
const DevQuickLogin = import.meta.env.DEV ? DevQuickLoginPanel : null;

const I18N_PREFIX = "app.auth.login";

function LoginPage() {
  const { t, i18n } = useTranslation(undefined, {
    keyPrefix: I18N_PREFIX,
  });
  // Shared labels live outside the login prefix.
  const { t: tRoot } = useTranslation();
  const locale = i18n.language;
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const rememberId = useId();
  const [remember, setRemember] = useState(false);

  const { mutateAsync, isPending } = useSignInWithEmailPass();
  const [_, setAuth] = useAuth();
  const prompt = usePrompt();
  // isPending alone only turns on once the network call starts, leaving a
  // gap where a fast double-click still fires.
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isBusy = isPending || isSubmitting;
  // Set when the password was right but the account has MFA on.
  const [mfaToken, setMfaToken] = useState<string | null>(null);

  const completeLogin = (accessToken: string) => {
    toast.success(t("success.message"));
    setAuth(accessToken);
    navigate(loginRedirectTarget(search.get("redirect")), {
      replace: true,
    });
  };

  const onSubmit: React.ComponentProps<typeof LoginForm>["onSubmit"] = async (
    data,
  ) => {
    const { email, password } = data;
    await mutateAsync(
      {
        email,
        password,
        rememberMe: remember,
      },
      {
        onError: (error) => {
          if (error?.statusCode === USER_BLOCKED_FORBIDDEN_STATUS_CODE) {
            prompt({
              title: t("errors.banned.title"),
              description: t("errors.banned.description"),
              confirmText: t("actions.ok"),
              cancelText: tRoot("actions.cancel"),
            });
            return;
          }
          // Right password, email not verified yet (e.g. an account an
          // admin created): go enter the emailed code instead of a dead end.
          const userId = error?.data?.id;
          const redirect = search.get("redirect");
          if (
            error?.statusCode === USER_EMAIL_NOT_VERIFIED_STATUS_CODE &&
            userId
          ) {
            navigate({
              pathname: `/${ROUTES.VerifyEmail}`,
              search: `?${new URLSearchParams({
                email,
                userId,
                ...(redirect ? { redirect } : {}),
              })}`,
            });
            return;
          }
          toast.error(error?.message ?? t("failed.message"));
        },
        onSuccess: (data) => {
          if (isMfaChallenge(data)) {
            setMfaToken(data.mfaToken);
            return;
          }
          completeLogin(data.accessToken);
        },
      },
    );
  };

  if (mfaToken) {
    return (
      <LoginMfaStep
        mfaToken={mfaToken}
        onSuccess={completeLogin}
        onRestart={() => setMfaToken(null)}
      />
    );
  }

  return (
    <div className="flex w-[280px] flex-col gap-y-4">
      <div
        className={clx(
          ENTER_BLOCK,
          "[transition-delay:0ms]",
          "flex flex-col items-center gap-y-1 text-center",
        )}
      >
        <h1 className="text-ui-fg-base text-base font-bold leading-normal">
          {t("title")}
        </h1>
        <p className="txt-compact-xsmall-plus text-ui-fg-muted">
          {t("description")}
        </p>
      </div>

      <div
        className={clx(
          ENTER_BLOCK,
          "[transition-delay:60ms]",
          "flex flex-col gap-y-4",
        )}
      >
        <SocialLogin />

        <div className="flex flex-col gap-y-2">
          <LoginForm
            locale={locale === "vi" ? "vi" : "en"}
            id={LOGIN_FORM_ID}
            onSubmit={onSubmit}
            onSubmittingChange={setIsSubmitting}
            messages={{
              emailPlaceholder: t("fields.email"),
              passwordPlaceholder: t("fields.password"),
            }}
            disabled={isBusy}
          />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-x-2">
              <Checkbox
                id={rememberId}
                checked={remember}
                onCheckedChange={(value) => setRemember(value === true)}
                disabled={isBusy}
              />
              <Label
                htmlFor={rememberId}
                size="small"
                weight="plus"
                className="text-ui-fg-muted"
              >
                {t("actions.remember")}
              </Label>
            </div>
            <LinkButton
              to={`/${ROUTES.ForgotPassword}`}
              variant="primary"
              className="text-ui-fg-muted hover:text-ui-fg-subtle"
              disabled={isBusy}
            >
              {t("actions.forgotPassword")}
            </LinkButton>
          </div>
        </div>
      </div>

      <div
        className={clx(
          ENTER_BLOCK,
          "[transition-delay:120ms]",
          "flex flex-col items-center gap-y-2",
        )}
      >
        <Button
          variant="primary"
          className="w-full"
          type="submit"
          form={LOGIN_FORM_ID}
          isLoading={isBusy}
        >
          {t("actions.loginButton")}
        </Button>
        <p className="txt-compact-small text-ui-fg-muted">
          <Trans
            i18nKey={`${I18N_PREFIX}.actions.signUpRedirect`}
            components={[
              <LinkButton
                to={withRedirect(`/${ROUTES.SignUp}`, search.get("redirect"))}
                disabled={isBusy}
              />,
            ]}
          />
        </p>
      </div>

      {DevQuickLogin && (
        <div className={clx(ENTER_BLOCK, "[transition-delay:120ms]")}>
          <DevQuickLogin onLogin={onSubmit} />
        </div>
      )}
    </div>
  );
}

export { LoginPage };
