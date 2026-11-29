import { ArrowDownMini, DotsSix, Trash } from "@medusajs/icons";
import { IconButton, Text } from "@medusajs/ui";
import { Reorder, useDragControls } from "motion/react";
import type { FC, KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import type { FlowEditProps, MarketingStepType } from "../../types";
import type { StepFormData, StepPlace } from "../steps";
import { FlowBranch } from "./flow-branch";
import { FlowStepFields } from "./flow-step-fields";
import { FlowStepIcon } from "./flow-step-icon";
import { FlowWindowWarning } from "./flow-window-warning";

type FlowStepCardProps = FlowEditProps & {
  step: StepFormData;
  onMove: (by: -1 | 1) => void;
  onAdd: (type: MarketingStepType, place: StepPlace) => void;
};

/**
 * One step of "Các bước". The handle drags it, or moves it with the
 * arrow keys; "Nếu khách đã trả lời" holds its Có and Chưa steps.
 */
export const FlowStepCard: FC<FlowStepCardProps> = ({
  step,
  onMove,
  onAdd,
  ...edit
}) => {
  const { t } = useTranslation();
  const controls = useDragControls();

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    onMove(e.key === "ArrowUp" ? -1 : 1);
  };

  return (
    <Reorder.Item
      as="div"
      value={step}
      dragListener={false}
      dragControls={controls}
      className="flex flex-col gap-y-2"
    >
      <div className="text-ui-fg-muted flex justify-center" aria-hidden>
        <ArrowDownMini />
      </div>
      <div className="bg-ui-bg-base shadow-borders-base flex flex-col gap-y-3 rounded-lg p-3">
        <div className="flex items-start gap-x-2">
          <button
            type="button"
            aria-label={t("marketing.custom.flow.move")}
            className="text-ui-fg-muted hover:text-ui-fg-subtle focus-visible:shadow-borders-focus mt-1 shrink-0 cursor-grab touch-none rounded outline-none active:cursor-grabbing"
            onPointerDown={(e) => controls.start(e)}
            onKeyDown={onKeyDown}
          >
            <DotsSix />
          </button>
          <div className="bg-ui-bg-component shadow-borders-base text-ui-fg-subtle flex size-7 shrink-0 items-center justify-center rounded-md">
            <FlowStepIcon type={step.type} />
          </div>
          <div className="min-w-0 flex-1 pt-0.5">
            {step.type === "IF_REPLIED" ? (
              <Text size="small" weight="plus" className="pt-1">
                {t("marketing.custom.flow.type.IF_REPLIED")}
              </Text>
            ) : (
              <FlowStepFields
                step={step}
                messages={edit.messages}
                tags={edit.tags}
                onChange={(patch) => edit.onChange(step.key, patch)}
              />
            )}
          </div>
          <IconButton
            type="button"
            size="small"
            variant="transparent"
            className="shrink-0"
            aria-label={t("marketing.custom.flow.remove")}
            onClick={() => edit.onRemove(step.key)}
          >
            <Trash />
          </IconButton>
        </div>
        {/* Under the name, as wide as the card: the phone needs the room. */}
        {step.type === "IF_REPLIED" && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:pl-14">
            {(["yes", "no"] as const).map((side) => (
              <FlowBranch
                key={side}
                side={side}
                steps={step[side] ?? []}
                onAdd={(type) => onAdd(type, { key: step.key, side })}
                onReorder={(next) => edit.onChange(step.key, { [side]: next })}
                {...edit}
              />
            ))}
          </div>
        )}
        <div className="empty:hidden sm:pl-14">
          <FlowWindowWarning hours={edit.hours.get(step.key)} />
        </div>
      </div>
    </Reorder.Item>
  );
};
