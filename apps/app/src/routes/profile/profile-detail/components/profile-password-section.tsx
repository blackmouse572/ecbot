import { useChangePassword } from "@/hooks/api";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Container, Heading, toast } from "@medusajs/ui";
import {
  Form,
  PasswordInput,
  PasswordStrength,
} from "@repo/ui/common-components";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  changePasswordFormSchema,
  type TChangePasswordFormSchema,
} from "./profile-password-schema";

// Zod carries a bare token; the field decides how to phrase it.
const localizeError = (
  message: string | undefined,
  t: (key: string) => string,
) => {
  if (message === "passwordMismatch")
    return t("changePassword.errors.mismatch");
  if (message === "weak") return t("changePassword.errors.weak");
  if (message === "sameAsCurrent")
    return t("changePassword.errors.sameAsCurrent");
  return message;
};

/** Đổi mật khẩu inside Hồ sơ: three labelled fields in a row (08c). */
export const ProfilePasswordSection = () => {
  const { t } = useTranslation();
  const { changePassword, isLoading } = useChangePassword();

  const form = useForm<TChangePasswordFormSchema>({
    resolver: zodResolver(changePasswordFormSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmNewPassword: "",
    },
  });

  const onSubmit = form.handleSubmit(
    async ({ currentPassword, newPassword }) => {
      try {
        await changePassword({ oldPassword: currentPassword, newPassword });
        toast.success(t("changePassword.success.message"));
        form.reset();
      } catch {
        toast.error(t("changePassword.errors.failed"));
      }
    },
  );

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading>{t("changePassword.domain")}</Heading>
      </div>
      <Form {...form}>
        <form onSubmit={onSubmit} className="divide-y">
          <div className="grid grid-cols-1 gap-4 px-6 py-4 md:grid-cols-3">
            <Form.Field
              control={form.control}
              name="currentPassword"
              render={({ field, fieldState }) => (
                <Form.Item>
                  <Form.Label>
                    {t("changePassword.fields.currentPassword")}
                  </Form.Label>
                  <Form.Control>
                    <PasswordInput
                      autoComplete="current-password"
                      errorMessage={localizeError(fieldState.error?.message, t)}
                      {...field}
                    />
                  </Form.Control>
                </Form.Item>
              )}
            />
            <Form.Field
              control={form.control}
              name="newPassword"
              render={({ field, fieldState }) => (
                <Form.Item>
                  <Form.Label>
                    {t("changePassword.fields.newPassword")}
                  </Form.Label>
                  <Form.Control>
                    <PasswordInput
                      autoComplete="new-password"
                      errorMessage={localizeError(fieldState.error?.message, t)}
                      {...field}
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
              name="confirmNewPassword"
              render={({ field, fieldState }) => (
                <Form.Item>
                  <Form.Label>
                    {t("changePassword.fields.confirmNewPassword")}
                  </Form.Label>
                  <Form.Control>
                    <PasswordInput
                      autoComplete="new-password"
                      errorMessage={localizeError(fieldState.error?.message, t)}
                      {...field}
                    />
                  </Form.Control>
                </Form.Item>
              )}
            />
          </div>
          <div className="flex justify-end px-6 py-4">
            <Button size="small" type="submit" isLoading={isLoading}>
              {t("changePassword.submit")}
            </Button>
          </div>
        </form>
      </Form>
    </Container>
  );
};
