import { Badge, Text } from "@medusajs/ui";
import { Reorder } from "motion/react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import type { FlowEditProps, MarketingStepType } from "../../types";
import { moveStep, type StepFormData } from "../steps";
import { FlowAddMenu } from "./flow-add-menu";
import { FlowBranchStep } from "./flow-branch-step";

type FlowBranchProps = FlowEditProps & {
  side: "yes" | "no";
  steps: StepFormData[];
  onAdd: (type: MarketingStepType) => void;
  /** The branch's steps in their new order. */
  onReorder: (steps: StepFormData[]) => void;
};

/** Có or Chưa under "Nếu khách đã trả lời": its own short list of steps. */
export const FlowBranch: FC<FlowBranchProps> = ({
  side,
  steps,
  onAdd,
  onReorder,
  ...edit
}) => {
  const { t } = useTranslation();

  return (
    <div className="bg-ui-bg-base shadow-borders-base flex min-w-0 flex-col gap-y-3 rounded-lg p-3">
      <Badge
        size="2xsmall"
        color={side === "yes" ? "green" : "orange"}
        className="self-start"
      >
        {t(`marketing.custom.flow.${side}`)}
      </Badge>
      {steps.length === 0 && (
        <Text size="small" className="text-ui-fg-muted">
          {t("marketing.custom.flow.empty")}
        </Text>
      )}
      <Reorder.Group
        as="div"
        axis="y"
        values={steps}
        onReorder={onReorder}
        className="flex flex-col gap-y-3 empty:hidden"
      >
        {steps.map((step) => (
          <FlowBranchStep
            key={step.key}
            step={step}
            side={side}
            onMove={(by) => onReorder(moveStep(steps, step.key, by))}
            {...edit}
          />
        ))}
      </Reorder.Group>
      <FlowAddMenu inBranch disabled={edit.full} onAdd={onAdd} />
    </div>
  );
};
