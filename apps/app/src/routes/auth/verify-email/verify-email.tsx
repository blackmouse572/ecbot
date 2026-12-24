import { useResendEmailOtp, useVerifyEmailOtp } from "@/hooks/api";
import { readApiError } from "@/libs/api-error";
import { useAuth } from "@/modules/auth";
import {
  loginRedirectTarget,
  withRedirect,
} from "@/modules/auth/login-redirect";
import { ROUTES } from "@/routes/constants";
import { useCountdown } from "@/hooks/use-countdown";
import {
  RESEND_COOLDOWN_SECONDS,
  RESEND_TOO_SOON_STATUS_CODE,
  TOO_MANY_REQUESTS_STATUS,
} from "../constants";
import { ENTER_BLOCK } from "@/libs/motion";
import { Button, clx, toast } from "@medusajs/ui";
import { VerifyEmailForm } from "@repo/auth/components";
import { LinkButton } from "@repo/ui/common-components";
import { useEffect, useRef } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

const I18N_PREFIX = "app.auth.verifyEmail";

const OTP_DIGIT_LENGTH = 6; // Default length for OTP input

const VerifyEmailPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [, setAuth] = useAuth();
  const email = searchParams.get("email") ?? "";
  const userId = searchParams.get("userId") ?? "";
  const redirect = searchParams.get("redirect");
  const { t } = useTranslation(undefined, {
    keyPrefix: I18N_PREFIX,
  });
  const { verifyEmail, isLoading } = useVerifyEmailOtp(email, userId);
  const { resendEmailOtp, isLoading: isResending } = useResendEmailOtp(
    email,
    userId,
  );
  // Sign-up just sent a code, and the API refuses another within a minute.
  // From login no email went out, so Resend works right away.
  const codeJustSent = Boolean(
    (useLocation().state as { codeJustSent?: boolean } | null)?.codeJustSent,
  );
  const countdown = useCountdown();
  const { start: startCountdown } = countdown;
  useEffect(() => {
    if (codeJustSent) startCountdown(RESEND_COOLDOWN_SECONDS);
  }, [codeJustSent, startCountdown]);
  const verifyEmailFormRef =
    useRef<React.ComponentRef<typeof VerifyEmailForm>>(null);

  // Auto-submit and the Verify button can both fire; one request at a time.
  const isVerifying = useRef(false);

  const onVerify = async (otp: string) => {
    if (!email || !userId || !otp || otp.length < OTP_DIGIT_LENGTH) return;
    if (isVerifying.current) return;
    isVerifying.current = true;
    try {
      const login = await verifyEmail(otp);
      toast.success(t("success.message"));
      // Signed in by the verify call: straight to the app, no second login.
      if (login?.accessToken) {
        setAuth(login.accessToken);
        navigate(loginRedirectTarget(redirect), { replace: true });
        return;
      }
      navigate(withRedirect(`/${ROUTES.Login}`, redirect), {
        replace: true,
      });
    } catch (error) {
      // Show the API's reason (e.g. the code expired, tap Resend), which the
      // bare "invalid code" message used to hide.
      const { status, message } = readApiError(error);
      toast.error(
        status === TOO_MANY_REQUESTS_STATUS
          ? t("errors.tooManyAttempts")
          : (message ?? t("errors.invalidOtp")),
      );
      verifyEmailFormRef.current?.reset();
    } finally {
      isVerifying.current = false;
    }
  };

  const resendOTP = async () => {
    if (!email || !userId) return;
    await resendEmailOtp(undefined, {
      onError: (error) => {
        const { code, message } = readApiError(error);
        if (code === RESEND_TOO_SOON_STATUS_CODE) {
          countdown.start(RESEND_COOLDOWN_SECONDS);
        }
        // The IP throttler's 429 carries a raw English message; the API's
        // own refusals (too soon, hourly cap) carry a localized reason.
        toast.error(
          code === TOO_MANY_REQUESTS_STATUS
            ? t("errors.tooManyAttempts")
            : (message ?? t("errors.resendOtpFailed")),
        );
      },
      onSuccess: () => {
        countdown.start(RESEND_COOLDOWN_SECONDS);
        toast.success(t("success.resendOtp"));
      },
    });
  };

  return (
    <div className="flex w-[280px] flex-col gap-y-4">
      <div
        className={clx(
          ENTER_BLOCK,
          "[transition-delay:0ms]",
          "flex flex-col items-center gap-y-1 text-center",
        )}
      >
        <h1 className="text-ui-fg-base text-base leading-normal font-medium">
          {t("title")}
        </h1>
        <p className="txt-compact-xsmall-plus text-ui-fg-muted">
          {t("description", { digit: OTP_DIGIT_LENGTH })}
        </p>
        <p className="txt-compact-xsmall-plus text-ui-fg-base break-all">
          {email}
        </p>
      </div>
      <div
        className={clx(
          ENTER_BLOCK,
          "[transition-delay:60ms]",
          "flex justify-center",
        )}
      >
        <VerifyEmailForm
          ref={verifyEmailFormRef}
          length={OTP_DIGIT_LENGTH}
          email={email}
          onVerify={onVerify}
        />
      </div>
      <div
        className={clx(
          ENTER_BLOCK,
          "[transition-delay:120ms]",
          "flex flex-col gap-y-4",
        )}
      >
        <Button
          className="w-full"
          disabled={isLoading}
          isLoading={isLoading}
          onClick={() => {
            const formValue = verifyEmailFormRef.current?.submit() ?? {
              otp: "",
            };
            onVerify(formValue.otp);
          }}
        >
          {t("actions.verifyButton")}
        </Button>
        <div className="txt-compact-small text-ui-fg-muted text-center">
          <Trans
            i18nKey={`${I18N_PREFIX}.actions.${countdown.secondsLeft > 0 ? "resendOtpIn" : "resendOtp"}`}
            values={{ seconds: countdown.secondsLeft }}
            components={[
              <LinkButton
                className="cursor-pointer tabular-nums disabled:cursor-default disabled:text-ui-fg-disabled"
                disabled={
                  countdown.secondsLeft > 0 ||
                  isLoading ||
                  isResending ||
                  !email ||
                  !userId
                }
                onClick={resendOTP}
              />,
            ]}
          />
        </div>
      </div>
    </div>
  );
};

export { VerifyEmailPage };
