import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Input } from "@medusajs/ui";
import {
  Form,
  PasswordInput,
  PasswordStrength,
  SwitchBox,
} from "@repo/ui/common-components";
import type { FC } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { setupSchema, type TSetupSchema } from "../schemas";

type SetupFormProps = {
  isBusy: boolean;
  onSubmit: (values: TSetupSchema) => Promise<void>;
};

export const SetupForm: FC<SetupFormProps> = ({ isBusy, onSubmit }) => {
  const { t } = useTranslation(undefined, { keyPrefix: "app.setup" });

  const form = useForm<TSetupSchema>({
    resolver: zodResolver(setupSchema),
    defaultValues: { name: "", email: "", password: "", signUpOpen: false },
  });

  const error = (message?: string) =>
    message ? t(`errors.${message}`, { defaultValue: message }) : undefined;

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="flex w-full flex-col gap-y-4"
        noValidate
      >
        <Form.Field
          control={form.control}
          name="name"
          render={({ field }) => (
            <Form.Item>
              <Form.Label>{t("fields.name")}</Form.Label>
              <Form.Control>
                <Input autoComplete="name" autoFocus {...field} />
              </Form.Control>
              <Form.ErrorMessage>
                {error(form.formState.errors.name?.message)}
              </Form.ErrorMessage>
            </Form.Item>
          )}
        />
        <Form.Field
          control={form.control}
          name="email"
          render={({ field }) => (
            <Form.Item>
              <Form.Label>{t("fields.email")}</Form.Label>
              <Form.Control>
                <Input type="email" autoComplete="email" {...field} />
              </Form.Control>
              <Form.ErrorMessage>
                {error(form.formState.errors.email?.message)}
              </Form.ErrorMessage>
            </Form.Item>
          )}
        />
        <Form.Field
          control={form.control}
          name="password"
          render={({ field, fieldState }) => (
            <Form.Item>
              <Form.Label>{t("fields.password")}</Form.Label>
              <Form.Control>
                <PasswordInput
                  autoComplete="new-password"
                  errorMessage={error(fieldState.error?.message)}
                  {...field}
                />
              </Form.Control>
              {field.value && (
                <PasswordStrength password={field.value} className="mt-3" />
              )}
            </Form.Item>
          )}
        />
        <SwitchBox
          control={form.control}
          name="signUpOpen"
          label={t("fields.signUpOpen")}
          description={t("fields.signUpOpenHint")}
        />
        <Button
          type="submit"
          variant="primary"
          className="w-full"
          isLoading={isBusy}
        >
          {t("actions.continue")}
        </Button>
      </form>
    </Form>
  );
};
