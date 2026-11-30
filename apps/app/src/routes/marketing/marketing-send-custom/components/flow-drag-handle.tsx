import { DotsSix } from "@medusajs/icons";
import type { DragControls } from "motion/react";
import type { FC, KeyboardEvent } from "react";

type FlowDragHandleProps = {
  /** The controls of the Reorder.Item this handle drags. */
  controls: DragControls;
  label: string;
  onMove: (by: -1 | 1) => void;
};

/** Drags its step, or moves it one place with ArrowUp and ArrowDown. */
export const FlowDragHandle: FC<FlowDragHandleProps> = ({
  controls,
  label,
  onMove,
}) => {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    onMove(e.key === "ArrowUp" ? -1 : 1);
  };

  return (
    <button
      type="button"
      aria-label={label}
      className="text-ui-fg-muted hover:text-ui-fg-subtle focus-visible:shadow-borders-focus mt-1 shrink-0 cursor-grab touch-none rounded outline-none active:cursor-grabbing"
      onPointerDown={(e) => controls.start(e)}
      onKeyDown={onKeyDown}
    >
      <DotsSix />
    </button>
  );
};
