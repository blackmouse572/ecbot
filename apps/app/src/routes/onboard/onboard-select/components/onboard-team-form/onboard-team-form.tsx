import { useTrackOnce } from "@/analytics/use-track-once";
import { ENTER_LIFT_180 } from "@/libs/motion";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Heading, Text, clx } from "@medusajs/ui";
import { Form, LogoBox } from "@repo/ui/common-components";
import {
  IconBrandFacebook,
  IconBrandGoogle,
  IconBrandTiktok,
  IconDots,
  IconUserHeart,
  IconUsersGroup,
} from "@tabler/icons-react";
import { useState, type FC, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  ACQUISITION_SOURCES,
  SIGNUP_STEPS,
  TEAM_SIZES,
} from "../../constants";
import { useOpenNewWorkspace } from "../../hooks/use-open-new-workspace";
import {
  onboardTeamSchema,
  type OnboardTeamValues,
  type OnboardWelcomeValues,
} from "../../schemas";
import { OnboardChoiceGroup } from "../onboard-choice-group/onboard-choice-group";
import { OnboardProgress } from "../onboard-progress/onboard-progress";

type Props = {
  /** The shop name and type from screen 1. */
  shop: OnboardWelcomeValues;
  /** Called before the workspace is created, so the page stops redirecting
   * to the dashboard the moment the new workspace appears in the list. */
  onStart?: () => void;
};

const BLOCK_ENTRANCE = clx(
  ENTER_LIFT_180,
  "motion-reduce:[transition-delay:0ms]",
);

const SOURCE_ICONS: Record<(typeof ACQUISITION_SOURCES)[number], ReactNode> = {
  FACEBOOK: <IconBrandFacebook size={16} />,
  TIKTOK: <IconBrandTiktok size={16} />,
  GOOGLE: <IconBrandGoogle size={16} />,
  FRIEND: <IconUserHeart size={16} />,
  COMMUNITY: <IconUsersGroup size={16} />,
  OTHER: <IconDots size={16} />,
};

/**
 * Sign-up screen 2: team size and where the owner heard about Ecbot. The
 * agent builder asks neither. "Vào Ecbot" saves both on the new workspace;
 * "Bỏ qua" creates it without them. Both then open the agent builder.
 */
export const OnboardTeamForm: FC<Props> = ({ shop, onStart }) => {
  const { t } = useTranslation();
  useTrackOnce("onboarding_step_viewed", { step: "team" }, "team");
  const openNewWorkspace = useOpenNewWorkspace();
  const [skipping, setSkipping] = useState(false);
  const form = useForm<OnboardTeamValues>({
    resolver: zodResolver(onboardTeamSchema),
  });

  const handleSubmit = form.handleSubmit(async (answers) => {
    onStart?.();
    await openNewWorkspace(shop, answers);
  });

  const skip = async () => {
    setSkipping(true);
    onStart?.();
    await openNewWorkspace(shop);
    setSkipping(false);
  };

  const busy = form.formState.isSubmitting || skipping;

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
          <OnboardProgress current={2} total={SIGNUP_STEPS} />
          <LogoBox />
          <div>
            <Heading className="font-bold">{t("onboard.team.title")}</Heading>
            <Text size="small" leading="normal" className="text-ui-fg-subtle">
              {t("onboard.team.description")}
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
            name="teamSize"
            control={form.control}
            render={({ field }) => (
              <Form.Item>
                <Form.Label>{t("onboard.team.fields.teamSize")}</Form.Label>
                <Form.Control>
                  <OnboardChoiceGroup
                    choices={TEAM_SIZES.map((size) => ({
                      value: size,
                      label: t(`onboard.team.teamSizes.${size}`),
                    }))}
                    value={field.value}
                    onValueChange={field.onChange}
                  />
                </Form.Control>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
          <Form.Field
            name="acquisitionSource"
            control={form.control}
            render={({ field }) => (
              <Form.Item>
                <Form.Label optional>
                  {t("onboard.team.fields.acquisitionSource")}
                </Form.Label>
                <Form.Control>
                  <OnboardChoiceGroup
                    className="sm:grid-cols-3"
                    choices={ACQUISITION_SOURCES.map((source) => ({
                      value: source,
                      label: t(`onboard.team.acquisitionSources.${source}`),
                      icon: SOURCE_ICONS[source],
                    }))}
                    value={field.value}
                    onValueChange={field.onChange}
                  />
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
            disabled={skipping}
          >
            {t("onboard.team.submit")}
          </Button>
          <Button
            type="button"
            variant="transparent"
            size="small"
            isLoading={skipping}
            disabled={busy && !skipping}
            onClick={skip}
          >
            {t("actions.skip")}
          </Button>
        </div>
      </form>
    </Form>
  );
};
