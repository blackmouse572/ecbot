import { useChangePassword } from "@/hooks/api";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Container, Heading, toast } from "@medusajs/ui";
import {
  Form,
  PasswordInput,
  PasswordStrength,
} from "@repo/ui/common-components";
import { useState } from "react";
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

/**
 * Mật khẩu inside Hồ sơ: folded behind one Đổi mật khẩu button (10h), since
 * few people change it each visit. Opens the three labelled fields (08c).
 */
export const ProfilePasswordSection = () => {
  const { t } = useTranslation();
  const { changePassword, isLoading } = useChangePassword();
  const [open, setOpen] = useState(false);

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
        setOpen(false);
      } catch {
        toast.error(t("changePassword.errors.failed"));
      }
    },
  );

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between gap-x-4 px-6 py-4 max-sm:px-4">
        <Heading>{t("changePassword.title")}</Heading>
        {!open && (
          <Button
            variant="secondary"
            size="small"
            onClick={() => setOpen(true)}
          >
            {t("changePassword.domain")}
          </Button>
        )}
      </div>
      {open && (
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
                        errorMessage={localizeError(
                          fieldState.error?.message,
                          t,
                        )}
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
                        errorMessage={localizeError(
                          fieldState.error?.message,
                          t,
                        )}
                        {...field}
                      />
                    </Form.Control>
                    {field.value && (
                      <PasswordStrength
                        password={field.value}
                        className="mt-3"
                      />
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
                        errorMessage={localizeError(
                          fieldState.error?.message,
                          t,
                        )}
                        {...field}
                      />
                    </Form.Control>
                  </Form.Item>
                )}
              />
            </div>
            <div className="flex justify-end gap-x-2 px-6 py-4">
              <Button
                size="small"
                variant="secondary"
                type="button"
                disabled={isLoading}
                onClick={() => {
                  form.reset();
                  setOpen(false);
                }}
              >
                {t("actions.cancel")}
              </Button>
              <Button size="small" type="submit" isLoading={isLoading}>
                {t("changePassword.submit")}
              </Button>
            </div>
          </form>
        </Form>
      )}
    </Container>
  );
};
