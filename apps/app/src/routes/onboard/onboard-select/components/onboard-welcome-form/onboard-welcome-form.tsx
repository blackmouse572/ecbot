import { useTrackOnce } from "@/analytics/use-track-once";
import { useLogout } from "@/hooks/api";
import { ENTER_LIFT_180 } from "@/libs/motion";
import { ROUTES } from "@/routes/constants";
import { zodResolver } from "@hookform/resolvers/zod";
import { businessTypeIcon } from "@/routes/chatbot/chatbot-create/agent-builder/components/business-type-icon";
import { EllipsisHorizontal } from "@medusajs/icons";
import { Button, Heading, Input, RadioGroup, Text, clx } from "@medusajs/ui";
import { TEMPLATE_TYPES } from "@repo/agent-blueprint";
import { Form, LogoBox } from "@repo/ui/common-components";
import type { FC } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { OTHER_BUSINESS_TYPE, SIGNUP_STEPS } from "../../constants";
import { onboardWelcomeSchema, type OnboardWelcomeValues } from "../../schemas";
import { OnboardSteps } from "../onboard-steps/onboard-steps";

type Props = {
  /** Called with the shop name and type; the team screen comes next. */
  onNext: (values: OnboardWelcomeValues) => void;
};

// The onboarding blocks add a reduced-motion delay reset on top of the shared
// entrance so the 60ms stagger disappears under reduced motion.
const BLOCK_ENTRANCE = clx(
  ENTER_LIFT_180,
  "motion-reduce:[transition-delay:0ms]",
);

/**
 * Sign-up screen 1: the business name and type. Nothing is created yet: the
 * team screen creates the workspace, then the owner says where orders go and
 * lands on the dashboard.
 */
export const OnboardWelcomeForm: FC<Props> = ({ onNext }) => {
  const { t } = useTranslation();
  useTrackOnce("onboarding_step_viewed", { step: "welcome" }, "welcome");
  const logout = useLogout();
  const form = useForm<OnboardWelcomeValues>({
    resolver: zodResolver(onboardWelcomeSchema),
    defaultValues: { name: "", type: "" },
  });

  const handleSubmit = form.handleSubmit(onNext);

  const choices = [
    ...TEMPLATE_TYPES.map((type) => ({
      value: type,
      label: t(`agentBuilder.types.${type}`),
      icon: businessTypeIcon(type),
    })),
    {
      value: OTHER_BUSINESS_TYPE,
      label: t("onboard.welcome.other"),
      icon: <EllipsisHorizontal />,
    },
  ];

  return (
    <Form {...form}>
      <form
        onSubmit={handleSubmit}
        className="mx-auto flex w-full max-w-[640px] flex-col items-center gap-8 px-4 py-8"
      >
        <div
          className={clx(
            BLOCK_ENTRANCE,
            "[transition-delay:0ms]",
            "flex flex-col items-center gap-4 text-center",
          )}
        >
          <OnboardSteps step={1} total={SIGNUP_STEPS} />
          <LogoBox />
          <div>
            <Heading className="font-bold">
              {t("onboard.welcome.title")}
            </Heading>
            <Text size="small" leading="normal" className="text-ui-fg-subtle">
              {t("onboard.welcome.description")}
            </Text>
          </div>
        </div>
        <div
          className={clx(
            BLOCK_ENTRANCE,
            "[transition-delay:60ms]",
            "flex w-full flex-col gap-6",
          )}
        >
          <Form.Field
            name="name"
            control={form.control}
            render={({ field }) => (
              <Form.Item>
                <Form.Label>{t("onboard.welcome.fields.name")}</Form.Label>
                <Form.Control>
                  <Input
                    placeholder={t("onboard.welcome.placeholders.name")}
                    {...field}
                  />
                </Form.Control>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
          <Form.Field
            name="type"
            control={form.control}
            render={({ field }) => (
              <Form.Item>
                <Form.Label optional>
                  {t("onboard.welcome.fields.type")}
                </Form.Label>
                <Form.Control>
                  <RadioGroup
                    className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                    value={field.value}
                    onValueChange={field.onChange}
                  >
                    {choices.map((choice) => (
                      <label
                        key={choice.value}
                        className="shadow-borders-base bg-ui-bg-base hover:bg-ui-bg-base-hover has-[[data-state=checked]]:shadow-borders-interactive-with-active flex cursor-pointer items-center gap-x-3 rounded-lg px-3 py-2.5 transition-[color,background-color,box-shadow]"
                      >
                        <RadioGroup.Item value={choice.value} />
                        <span className="text-ui-fg-subtle flex shrink-0">
                          {choice.icon}
                        </span>
                        <Text size="small" weight="plus" leading="compact">
                          {choice.label}
                        </Text>
                      </label>
                    ))}
                  </RadioGroup>
                </Form.Control>
              </Form.Item>
            )}
          />
        </div>
        <div
          className={clx(
            BLOCK_ENTRANCE,
            "[transition-delay:120ms]",
            "flex w-full max-w-[300px] flex-col items-center gap-3",
          )}
        >
          <Button
            type="submit"
            className="w-full"
            isLoading={form.formState.isSubmitting}
          >
            {t("onboard.welcome.submit")}
          </Button>
          <Text size="small" className="text-ui-fg-subtle text-center">
            {t("onboard.welcome.invited")}{" "}
            <Link
              to={`/${ROUTES.Onboard}/${ROUTES.OnboardJoin}`}
              className="text-ui-fg-interactive hover:text-ui-fg-interactive-hover whitespace-nowrap"
            >
              {t("onboard.welcome.joinLink")}
            </Link>
          </Text>
          <Button
            type="button"
            variant="transparent"
            size="small"
            onClick={() => logout()}
          >
            {t("app.menus.actions.logout")}
          </Button>
        </div>
      </form>
    </Form>
  );
};
