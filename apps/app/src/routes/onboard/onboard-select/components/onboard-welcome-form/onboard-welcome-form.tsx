import { useTrackOnce } from "@/analytics/use-track-once";
import { useLogout } from "@/hooks/api";
import { useCreateWorkspace } from "@/hooks/api/workspace";
import { readApiError } from "@/libs/api-error";
import { ENTER_LIFT_180 } from "@/libs/motion";
import { ROUTES } from "@/routes/constants";
import { zodResolver } from "@hookform/resolvers/zod";
import { businessTypeIcon } from "@/routes/chatbot/chatbot-create/agent-builder/components/business-type-icon";
import { EllipsisHorizontal } from "@medusajs/icons";
import {
  Button,
  Heading,
  Input,
  RadioGroup,
  Text,
  clx,
  toast,
} from "@medusajs/ui";
import { TEMPLATE_TYPES } from "@repo/agent-blueprint";
import { Form, LogoBox } from "@repo/ui/common-components";
import type { FC } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { OTHER_BUSINESS_TYPE, SIGNUP_STEPS } from "../../constants";
import { onboardWelcomeSchema, type OnboardWelcomeValues } from "../../schemas";
import { suffixedWorkspaceSlug } from "../../utils/suffixed-workspace-slug";
import { OnboardSteps } from "../onboard-steps/onboard-steps";

type Props = {
  /** Called before the workspace is created, so the page stops redirecting
   * to the dashboard the moment the new workspace appears in the list. */
  onStart?: () => void;
};

const slugOf = (res: unknown) =>
  (res as { data?: { data?: { slug?: string } } })?.data?.data?.slug;

// The onboarding blocks add a reduced-motion delay reset on top of the shared
// entrance so the 60ms stagger disappears under reduced motion.
const BLOCK_ENTRANCE = clx(
  ENTER_LIFT_180,
  "motion-reduce:[transition-delay:0ms]",
);

/**
 * The first screen after signup: the business name and type. The workspace is
 * created from the name (address generated, avatar later), then the owner
 * says where orders go (screen 2) and lands in the agent builder with that
 * type's template.
 */
export const OnboardWelcomeForm: FC<Props> = ({ onStart }) => {
  const { t } = useTranslation();
  useTrackOnce("onboarding_step_viewed", { step: "welcome" }, "welcome");
  const navigate = useNavigate();
  const logout = useLogout();
  const { mutateAsync: createWorkspace } = useCreateWorkspace();
  const form = useForm<OnboardWelcomeValues>({
    resolver: zodResolver(onboardWelcomeSchema),
    defaultValues: { name: "", type: "" },
  });

  // The name's address may be taken by another workspace: try once more with
  // a short random suffix rather than asking the owner to pick one.
  const create = async (name: string) => {
    try {
      return slugOf(await createWorkspace({ name }));
    } catch (e) {
      if ((e as { status?: number })?.status !== 409) throw e;
      return slugOf(
        await createWorkspace({ name, slug: suffixedWorkspaceSlug(name) }),
      );
    }
  };

  const handleSubmit = form.handleSubmit(async ({ name, type }) => {
    onStart?.();
    try {
      const slug = await create(name);
      if (!slug) throw new Error("missing workspace slug");
      // Screen 2 asks where orders go, then passes the rest to the builder.
      const params = new URLSearchParams({ workspace: slug });
      if (type && type !== OTHER_BUSINESS_TYPE) params.set("template", type);
      params.set("businessName", name);
      navigate(`/${ROUTES.Onboard}/${ROUTES.OnboardOrders}?${params}`);
    } catch (e) {
      toast.error(readApiError(e).message ?? t("onboard.create.toast.error"));
    }
  });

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
