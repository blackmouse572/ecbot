import { EASE_OUT } from "@/libs/motion";
import { Tabs } from "@medusajs/ui";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type FC, type ReactNode } from "react";

const ENTER_DURATION = 0.18;
const EXIT_DURATION = 0.12;
const ENTER_DISTANCE = 32;
const EXIT_DISTANCE = 24;

const SLIDE_VARIANTS = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction * ENTER_DISTANCE,
  }),
  center: { opacity: 1, x: 0 },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction * -EXIT_DISTANCE,
    transition: { duration: EXIT_DURATION, ease: EASE_OUT },
  }),
};

const FADE_VARIANTS = {
  enter: { opacity: 0 },
  center: { opacity: 1 },
  exit: {
    opacity: 0,
    transition: { duration: EXIT_DURATION, ease: EASE_OUT },
  },
};

type AnimatedTabsContentProps = {
  /** The value of the open tab. */
  value: string;
  /** Every tab value in display order, so the panel knows which way to move. */
  tabs: readonly string[];
  /** The open tab's content. */
  children: ReactNode;
  /** Layout classes for the panel, such as `flex flex-col gap-y-3`. */
  className?: string;
};

/**
 * The content panel shared by tabbed pages. It slides in from the side of the
 * tab the reader picked, while the previous panel slides out the other way.
 * The slide is clipped on a wrapper padded 8px past the panel, so card
 * borders and ring shadows are not cut at the column edge and the page never
 * scrolls sideways. Reduced motion keeps the fade and drops the slide.
 */
export const AnimatedTabsContent: FC<AnimatedTabsContentProps> = ({
  value,
  tabs,
  children,
  className,
}) => {
  const reduceMotion = useReducedMotion();

  // Keep the direction of the last change next to the value it belongs to.
  // Deriving it in state instead of a ref means an interrupted render cannot
  // leave a stale direction behind for the panel that is still leaving.
  const [tracked, setTracked] = useState({ value, direction: 0 });
  let direction = tracked.direction;
  if (tracked.value !== value) {
    const nextIndex = tabs.indexOf(value);
    const previousIndex = tabs.indexOf(tracked.value);
    direction = nextIndex > previousIndex ? 1 : -1;
    setTracked({ value, direction });
  }

  return (
    <Tabs.Content value={value} className="w-full">
      {/* The padding and negative margin keep the panel the same width while
          moving the clip edge 8px outside its border and ring shadow. */}
      <div className="-mx-2 overflow-x-clip px-2">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={value}
            custom={direction}
            variants={reduceMotion ? FADE_VARIANTS : SLIDE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: ENTER_DURATION, ease: EASE_OUT }}
            className={className}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
    </Tabs.Content>
  );
};
