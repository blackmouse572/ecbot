import { useCustomerTagList } from "@/hooks/api/customer-tags";
import { useMarketingAudiencePreview } from "@/hooks/api/marketing-sends";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { PlaySolid } from "@medusajs/icons";
import { Text } from "@medusajs/ui";
import { Reorder } from "motion/react";
import { useMemo, type FC } from "react";
import { useFormState, useWatch, type UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  MARKETING_STEPS_MAX,
  MARKETING_WINDOW_PLATFORMS,
} from "../../constants";
import type { MarketingCustomSendFormData } from "../../schemas";
import type { MarketingStepType } from "../../types";
import {
  moveStep,
  newStep,
  removeStep,
  stepCount,
  updateStep,
  waitHours,
  withStep,
  type StepFormData,
  type StepPlace,
} from "../steps";
import { audienceOf, withPick } from "../utils";
import { FlowAddMenu } from "./flow-add-menu";
import { FlowStepCard } from "./flow-step-card";

/** "Các bước": what happens to each customer, in order. */
export const FlowSteps: FC<{
  form: UseFormReturn<MarketingCustomSendFormData>;
}> = ({ form }) => {
  const { t } = useTranslation();
  const { tags } = useCustomerTagList();

  const { errors, isSubmitted } = useFormState({
    control: form.control,
    name: "steps",
  });

  const [steps, messages, match, conditions, excluded, only] = useWatch({
    control: form.control,
    name: [
      "steps",
      "messages",
      "match",
      "conditions",
      "excludedCustomerIds",
      "onlyCustomerIds",
    ],
  });

  // The same count as Gửi cho ai, so it comes from the cache.
  const { workspaceSlug } = useWorkspaceParams();
  const audience = audienceOf(match, conditions);

  const { preview } = useMarketingAudiencePreview(
    workspaceSlug,
    withPick(audience, { excluded, only }),
    { enabled: audience.conditions.length > 0 },
  );

  // Until it loads, warn for every channel with a window.
  const platforms = preview
    ? preview.pages.map((page) => page.platform)
    : MARKETING_WINDOW_PLATFORMS;

  const hours = useMemo(() => waitHours(steps), [steps]);
  const texts = messages.map((m) => m.text);

  const set = (next: StepFormData[]) =>
    form.setValue("steps", next, {
      shouldDirty: true,
      shouldValidate: isSubmitted,
    });

  const add = (type: MarketingStepType, place?: StepPlace) =>
    set(withStep(steps, newStep(type), place));

  const edit = {
    messages: texts,
    tags,
    hours,
    platforms,
    full: stepCount(steps) >= MARKETING_STEPS_MAX,
    onChange: (key: string, patch: Partial<StepFormData>) =>
      set(updateStep(steps, key, patch)),
    onRemove: (key: string) => set(removeStep(steps, key)),
  };

  const error = errors.steps?.root?.message ?? errors.steps?.message;

  return (
    <div className="flex flex-col gap-y-2">
      <Text size="small" weight="plus">
        {t("marketing.custom.flow.title")}
      </Text>
      <div className="bg-ui-bg-subtle shadow-borders-base flex flex-col gap-y-2 rounded-lg p-3">
        <div className="bg-ui-bg-base shadow-borders-base flex items-center gap-x-2 rounded-lg p-3">
          <div className="bg-ui-bg-component shadow-borders-base text-ui-fg-subtle flex size-7 items-center justify-center rounded-md">
            <PlaySolid />
          </div>
          <Text size="small" weight="plus">
            {t("marketing.custom.flow.start")}
          </Text>
        </div>
        <Reorder.Group
          as="div"
          axis="y"
          values={steps}
          onReorder={set}
          className="flex flex-col gap-y-2"
        >
          {steps.map((step) => (
            <FlowStepCard
              key={step.key}
              step={step}
              onMove={(by) => set(moveStep(steps, step.key, by))}
              onAdd={add}
              {...edit}
            />
          ))}
        </Reorder.Group>
        <FlowAddMenu disabled={edit.full} onAdd={(type) => add(type)} />
      </div>
      {error && (
        <Text size="small" className="text-ui-fg-error">
          {error}
        </Text>
      )}
    </div>
  );
};
