import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Input } from "@medusajs/ui";
import {
  Form,
  PasswordInput,
  PasswordStrength,
  SwitchBox,
} from "@repo/ui/common-components";
import { EASE_OUT } from "@/libs/motion";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { CSSProperties, FC } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { setupSchema, type TSetupSchema } from "../schemas";

// Fields rise in one after another, following the heading and its line.
const rise = (index: number) => ({
  className: "animate-text-rise",
  style: { animationDelay: `${80 + index * 40}ms` } satisfies CSSProperties,
});

type SetupFormProps = {
  isBusy: boolean;
  onSubmit: (values: TSetupSchema) => Promise<void>;
};

export const SetupForm: FC<SetupFormProps> = ({ isBusy, onSubmit }) => {
  const { t } = useTranslation(undefined, { keyPrefix: "app.setup" });
  const reduceMotion = useReducedMotion();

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
            <Form.Item {...rise(0)}>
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
            <Form.Item {...rise(1)}>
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
            <Form.Item {...rise(2)}>
              <Form.Label>{t("fields.password")}</Form.Label>
              <Form.Control>
                <PasswordInput
                  autoComplete="new-password"
                  errorMessage={error(fieldState.error?.message)}
                  {...field}
                />
              </Form.Control>
              <AnimatePresence initial={false}>
                {field.value && (
                  <motion.div
                    key="strength"
                    className="overflow-hidden"
                    initial={
                      reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }
                    }
                    animate={
                      reduceMotion
                        ? { opacity: 1 }
                        : { opacity: 1, height: "auto" }
                    }
                    exit={
                      reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }
                    }
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                  >
                    <PasswordStrength password={field.value} className="pt-3" />
                  </motion.div>
                )}
              </AnimatePresence>
            </Form.Item>
          )}
        />
        <div {...rise(3)}>
          <SwitchBox
            control={form.control}
            name="signUpOpen"
            label={t("fields.signUpOpen")}
            description={t("fields.signUpOpenHint")}
          />
        </div>
        <div {...rise(4)}>
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            isLoading={isBusy}
          >
            {t("actions.continue")}
          </Button>
        </div>
      </form>
    </Form>
  );
};
