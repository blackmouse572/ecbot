import { DotsSix, XMark } from "@medusajs/icons";
import { IconButton } from "@medusajs/ui";
import { Reorder, useDragControls } from "motion/react";
import type { FC, KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import type { FlowEditProps } from "../../types";
import type { StepFormData } from "../steps";
import { FlowStepFields } from "./flow-step-fields";
import { FlowWindowWarning } from "./flow-window-warning";

type FlowBranchStepProps = FlowEditProps & {
  step: StepFormData;
  onMove: (by: -1 | 1) => void;
};

/** One step inside Có or Chưa. The handle drags it, or moves it with the arrow keys. */
export const FlowBranchStep: FC<FlowBranchStepProps> = ({
  step,
  onMove,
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
      className="bg-ui-bg-base flex flex-col gap-y-2"
    >
      <div className="flex min-w-0 items-start gap-x-2">
        <button
          type="button"
          aria-label={t("marketing.custom.flow.move")}
          className="text-ui-fg-muted hover:text-ui-fg-subtle focus-visible:shadow-borders-focus mt-1 shrink-0 cursor-grab touch-none rounded outline-none active:cursor-grabbing"
          onPointerDown={(e) => controls.start(e)}
          onKeyDown={onKeyDown}
        >
          <DotsSix />
        </button>
        <div className="min-w-0 flex-1">
          <FlowStepFields
            step={step}
            messages={edit.messages}
            tags={edit.tags}
            onChange={(patch) => edit.onChange(step.key, patch)}
          />
        </div>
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
    </Reorder.Item>
  );
};
