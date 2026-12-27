import { LegalText, LinkButton } from "@/components/common";
import { useAllCountriesShare } from "@/hooks/api";
import { useSignUpWithEmailPass } from "@/hooks/api/auth";
import { useInstance } from "@/hooks/api/instance";
import { readApiError } from "@/libs/api-error";
import {
  invitedEmailFromRedirect,
  isInviteRedirect,
  withRedirect,
} from "@/modules/auth/login-redirect";
import { ROUTES } from "@/routes/constants";
import { Button, toast } from "@medusajs/ui";
import { RegisterForm } from "@repo/auth/components";
import { CircularLoading } from "@repo/ui/common-components";
import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { SocialLogin } from "../components/social-login";
import { signupDefaultCountryId } from "../utils";

const REGISTER_FORM_ID = "register-form";

const I18N_PREFIX = "app.auth.register";

const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

function SignUpPage() {
  const { t, i18n } = useTranslation(undefined, {
    keyPrefix: I18N_PREFIX,
  });
  const locale = i18n.language;
  const navigate = useNavigate();
  // Set when an invite link sent the user here: kept through verification so
  // they land back on the invite, and its email fills the form.
  const redirect = useSearchParams()[0].get("redirect");
  const { countries, isError, error, isFetching } = useAllCountriesShare();
  const { signUp, isLoading } = useSignUpWithEmailPass();
  const { instance } = useInstance();
  // Covers the turnstile wait too — isLoading alone only turns on once the
  // network call starts, leaving a gap where a fast double-click still fires.
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isBusy = isLoading || isSubmitting;

  const countryList =
    countries?.map((country) => ({
      label: country.name,
      value: country.id,
    })) ?? [];

  const onSubmit: React.ComponentProps<
    typeof RegisterForm
  >["onSubmit"] = async (data) => {
    const { email, password, name, country, acceptTerms, turnstileToken } =
      data;

    let userId: string | undefined;
    try {
      userId = await signUp({
        email,
        password,
        name,
        country,
        acceptTerms,
        turnstileToken,
      });
    } catch (error) {
      // Show the API's own reason: the field errors go under their fields.
      const { message, fields } = readApiError(error);
      toast.error(message ?? t("errors.signUpFailed"));
      return fields;
    }
    if (!userId) {
      toast.error(t("errors.signUpFailed"));
      return;
    }
    toast.success(t("success.message"));
    navigate(
      {
        pathname: `/${ROUTES.VerifyEmail}`,
        search: `?${new URLSearchParams({
          email,
          userId,
          ...(redirect ? { redirect } : {}),
        })}`,
      },
      { state: { codeJustSent: true } },
    );
  };

  if (isError) {
    console.log("Error fetching countries:", error);
  }

  // This server only takes invited people, and this visitor has no invite.
  if (!instance.signUpOpen && !isInviteRedirect(redirect)) {
    return <Navigate to={`/${ROUTES.Login}`} replace />;
  }

  if (isFetching) {
    return <CircularLoading />;
  }
  return (
    <div className="flex w-[280px] flex-col gap-y-4">
      <div className="flex flex-col items-center gap-y-1 text-center">
        <h1 className="text-ui-fg-base text-base font-medium leading-normal">
          {t("title")}
        </h1>
        <p className="txt-compact-xsmall-plus text-ui-fg-muted">
          {t("description")}
        </p>
      </div>

      <SocialLogin />

      <RegisterForm
        id={REGISTER_FORM_ID}
        locale={locale === "vi" ? "vi" : "en"}
        onSubmittingChange={setIsSubmitting}
        countries={countryList}
        defaultEmail={invitedEmailFromRedirect(redirect)}
        defaultCountry={signupDefaultCountryId(countries ?? [], locale)}
        messages={{
          emailPlaceholder: t("fields.email"),
          namePlaceholder: t("fields.name"),
          countryPlaceholder: t("fields.country"),
          passwordPlaceholder: t("fields.password"),
          confirmPassword: {
            placeholder: t("fields.confirm-password"),
            error: {
              notMatchPassword: t("errors.passwordMismatch"),
            },
          },
          acceptTerms: {
            label: <LegalText i18nKey={`${I18N_PREFIX}.fields.acceptTerms`} />,
            required: t("errors.acceptTermsRequired"),
          },
          invalid: t("errors.invalidForm"),
        }}
        turnstile={
          TURNSTILE_SITE_KEY
            ? {
                siteKey: TURNSTILE_SITE_KEY,
                messages: {
                  required: t("errors.turnstileRequired"),
                  failed: t("errors.turnstileFailed"),
                  verifying: t("errors.turnstileVerifying"),
                  unavailable: t("errors.turnstileUnavailable"),
                  retry: t("errors.turnstileRetry"),
                },
              }
            : undefined
        }
        onSubmit={onSubmit}
      />

      <Button
        variant="primary"
        className="w-full"
        type="submit"
        form={REGISTER_FORM_ID}
        isLoading={isBusy}
      >
        {t("actions.registerButton")}
      </Button>

      <p className="txt-compact-small text-ui-fg-muted text-center">
        <Trans
          i18nKey={`${I18N_PREFIX}.actions.loginRedirect`}
          components={[
            <LinkButton
              to={withRedirect(`/${ROUTES.Login}`, redirect)}
            ></LinkButton>,
          ]}
        />
      </p>
    </div>
  );
}

export { SignUpPage };
