import { EASE_OUT } from "@/libs/motion";
import { clx } from "@medusajs/ui";
import { motion, useReducedMotion } from "motion/react";
import { useState, type FC, type ReactNode } from "react";
import {
  ITEM_ENTER_DURATION,
  ITEM_EXIT_DURATION,
  ITEM_FADE_DURATION,
} from "./constants";

type Props = {
  children: ReactNode;
  className?: string;
  /** `chip` grows from 95% in place, `row` opens and closes its height. */
  variant: "chip" | "row";
  /** Tint the item as it arrives: it came from the bot or a teammate. */
  flash?: boolean;
};

/**
 * One item of a list wrapped in `AnimatePresence initial={false}`: it fades
 * in (and out, faster) instead of popping, and the items around it slide
 * into place. Reduced motion keeps only the fade.
 */
export const AnimatedItem: FC<Props> = ({
  children,
  className,
  variant,
  flash = false,
}) => {
  const reduce = useReducedMotion();
  // Decided when the item mounts: later renders must not tint it again.
  const [flashed] = useState(flash);

  const hidden = reduce
    ? { opacity: 0 }
    : variant === "chip"
      ? { opacity: 0, scale: 0.95, filter: "blur(2px)" }
      : { opacity: 0, height: 0 };
  const shown = reduce
    ? { opacity: 1 }
    : variant === "chip"
      ? { opacity: 1, scale: 1, filter: "blur(0px)" }
      : { opacity: 1, height: "auto" };

  return (
    <motion.li
      layout={reduce ? false : "position"}
      initial={hidden}
      animate={shown}
      exit={{
        ...hidden,
        filter: undefined,
        transition: {
          duration: reduce ? ITEM_FADE_DURATION : ITEM_EXIT_DURATION,
          ease: EASE_OUT,
        },
      }}
      transition={{
        duration: reduce ? ITEM_FADE_DURATION : ITEM_ENTER_DURATION,
        ease: EASE_OUT,
      }}
      data-flash={flashed || undefined}
      className={clx(
        "group/item data-[flash]:animate-item-flash",
        variant === "row" && "overflow-hidden",
        className,
      )}
    >
      {children}
    </motion.li>
  );
};
