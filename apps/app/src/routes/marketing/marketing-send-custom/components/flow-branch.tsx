import { XMark } from "@medusajs/icons";
import { Badge, IconButton, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import type { FlowEditProps, MarketingStepType } from "../../types";
import type { StepFormData } from "../steps";
import { FlowAddMenu } from "./flow-add-menu";
import { FlowStepFields } from "./flow-step-fields";
import { FlowWindowWarning } from "./flow-window-warning";

type FlowBranchProps = FlowEditProps & {
  side: "yes" | "no";
  steps: StepFormData[];
  onAdd: (type: MarketingStepType) => void;
};

/** Có or Chưa under "Nếu khách đã trả lời": its own short list of steps. */
export const FlowBranch: FC<FlowBranchProps> = ({
  side,
  steps,
  onAdd,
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
      {steps.map((step) => (
        <div key={step.key} className="flex flex-col gap-y-2">
          <div className="flex min-w-0 items-start justify-between gap-x-2">
            <FlowStepFields
              step={step}
              messages={edit.messages}
              tags={edit.tags}
              onChange={(patch) => edit.onChange(step.key, patch)}
            />
            <IconButton
              type="button"
              size="2xsmall"
              variant="transparent"
              className="shrink-0"
              aria-label={t("marketing.custom.flow.remove")}
              onClick={() => edit.onRemove(step.key)}
            >
              <XMark />
            </IconButton>
          </div>
          <FlowWindowWarning hours={edit.hours.get(step.key)} />
        </div>
      ))}
      <FlowAddMenu inBranch disabled={edit.full} onAdd={onAdd} />
    </div>
  );
};
