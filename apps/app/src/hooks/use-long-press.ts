import { useEffect, useRef } from "react";
import type { MouseEvent, PointerEvent } from "react";

const HOLD_MS = 450;
// A finger that moves further than this is scrolling or swiping, not holding.
const MOVE_TOLERANCE_PX = 8;

/**
 * Calls `onLongPress` with the pressed element when a finger rests on it.
 * Touch only: a mouse has hover for the same actions.
 */
export const useLongPress = (onLongPress: (target: HTMLElement) => void) => {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = useRef({ x: 0, y: 0 });
  const touching = useRef(false);

  const cancel = () => {
    touching.current = false;
    clearTimeout(timer.current);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType !== "touch") return;
      const target = e.currentTarget;
      start.current = { x: e.clientX, y: e.clientY };
      clearTimeout(timer.current);
      touching.current = true;
      timer.current = setTimeout(() => onLongPress(target), HOLD_MS);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (!touching.current) return;
      const dx = Math.abs(e.clientX - start.current.x);
      const dy = Math.abs(e.clientY - start.current.y);
      if (dx > MOVE_TOLERANCE_PX || dy > MOVE_TOLERANCE_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    // The phone's own copy menu would open over ours.
    onContextMenu: (e: MouseEvent<HTMLElement>) => {
      if (touching.current) e.preventDefault();
    },
  };
};
