import { LinkButton } from "@/components/common";
import { useResetPassword, useResetPasswordToken } from "@/hooks/api";
import { ROUTES } from "@/routes/constants";
import { zodResolver } from "@hookform/resolvers/zod";
import { ENTER_BLOCK } from "@/libs/motion";
import { Button, clx, toast } from "@medusajs/ui";
import {
  CircularLoading,
  Form,
  PasswordInput,
  PasswordStrength,
} from "@repo/ui/common-components";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { resetPasswordSchema, type TResetPasswordSchema } from "../schemas";

const I18N_PREFIX = "app.auth.resetPassword";

function ResetPasswordPage() {
  const { t } = useTranslation(undefined, { keyPrefix: I18N_PREFIX });
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const { isLoading: isCheckingToken, isError: isTokenInvalid } =
    useResetPasswordToken(token);
  const { resetPassword, isLoading: isResetting } = useResetPassword(token);

  const form = useForm<TResetPasswordSchema>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const onReset = form.handleSubmit(async ({ newPassword }) => {
    try {
      await resetPassword(newPassword);
      toast.success(t("success.message"));
      navigate(`/${ROUTES.Login}`, { replace: true });
    } catch {
      toast.error(t("errors.resetFailed"));
    }
  });

  if (!token || isTokenInvalid) {
    return (
      <div className="flex w-[280px] flex-col items-center gap-y-4 text-center">
        <div
          className={clx(
            ENTER_BLOCK,
            "[transition-delay:0ms]",
            "flex flex-col gap-y-1",
          )}
        >
          <h1 className="text-ui-fg-base text-base font-medium leading-normal">
            {t("expired.title")}
          </h1>
          <p className="txt-compact-xsmall-plus text-ui-fg-muted">
            {t("expired.description")}
          </p>
        </div>
        <Button
          variant="primary"
          className={clx(ENTER_BLOCK, "[transition-delay:60ms]", "w-full")}
          asChild
        >
          <Link to={`/${ROUTES.ForgotPassword}`}>
            {t("actions.requestNew")}
          </Link>
        </Button>
      </div>
    );
  }

  if (isCheckingToken) {
    return <CircularLoading />;
  }

  return (
    <div className="flex w-[280px] flex-col items-center gap-y-4">
      <div
        className={clx(
          ENTER_BLOCK,
          "[transition-delay:0ms]",
          "flex flex-col items-center gap-y-1 text-center",
        )}
      >
        <h1 className="text-ui-fg-base text-base font-medium leading-normal">
          {t("title")}
        </h1>
        <p className="txt-compact-xsmall-plus text-ui-fg-muted">
          {t("description")}
        </p>
      </div>

      {/* The link in the email is enough to choose a new password (#187).
          No bot trap here: the emailed token already keeps bots out, and a
          password manager fills a lone text field as the username, which
          silently dropped the submit. */}
      <Form {...form}>
        <form
          onSubmit={onReset}
          className={clx(
            ENTER_BLOCK,
            "[transition-delay:60ms]",
            "relative flex w-full flex-col gap-y-4",
          )}
        >
          <div className="flex flex-col gap-y-3">
            <Form.Field
              control={form.control}
              name="newPassword"
              render={({ field, fieldState }) => (
                <Form.Item>
                  <Form.Control>
                    <PasswordInput
                      autoComplete="new-password"
                      autoFocus
                      errorMessage={
                        fieldState.error?.message === "weak"
                          ? t("errors.weak")
                          : fieldState.error?.message
                      }
                      {...field}
                      className="bg-ui-bg-field-component"
                      placeholder={t("fields.newPassword")}
                    />
                  </Form.Control>
                  {field.value && (
                    <PasswordStrength password={field.value} className="mt-3" />
                  )}
                </Form.Item>
              )}
            />
            <Form.Field
              control={form.control}
              name="confirmPassword"
              render={({ field, fieldState }) => (
                <Form.Item>
                  <Form.Control>
                    <PasswordInput
                      autoComplete="new-password"
                      errorMessage={
                        fieldState.error?.message === "passwordMismatch"
                          ? t("errors.passwordMismatch")
                          : fieldState.error?.message
                      }
                      {...field}
                      className="bg-ui-bg-field-component"
                      placeholder={t("fields.confirmPassword")}
                    />
                  </Form.Control>
                </Form.Item>
              )}
            />
          </div>
          <Button
            variant="primary"
            className="w-full"
            type="submit"
            isLoading={isResetting}
          >
            {t("actions.resetButton")}
          </Button>
        </form>
      </Form>

      <p
        className={clx(
          ENTER_BLOCK,
          "[transition-delay:120ms]",
          "txt-compact-small text-ui-fg-muted",
        )}
      >
        <LinkButton to={`/${ROUTES.Login}`}>
          {t("actions.backToLogin")}
        </LinkButton>
      </p>
    </div>
  );
}

export { ResetPasswordPage };
