import { EASE_OUT } from "@/libs/motion";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  useLayoutEffect,
  useRef,
  useState,
  type FC,
  type ReactNode,
} from "react";

/** Under 300ms (DESIGN.md §7); what leaves goes a little faster. */
const ENTER = 0.22;
const EXIT = 0.15;

/**
 * Opens and closes its height as `show` changes, fading its content, so the
 * fields below slide instead of jumping. Shown on first render it stays put
 * (a page that loads with it is not a change). Reduced motion keeps the fade.
 */
export const LinkReveal: FC<{ show: boolean; children: ReactNode }> = ({
  show,
  children,
}) => {
  const reduce = useReducedMotion();
  // Clip only while the height moves: settled, a clip would cut the card's
  // shadow ring, and padding for it would break the form's spacing.
  const [moving, setMoving] = useState(false);
  const hidden = reduce ? { opacity: 0 } : { opacity: 0, height: 0 };

  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={hidden}
          animate={reduce ? { opacity: 1 } : { opacity: 1, height: "auto" }}
          exit={{ ...hidden, transition: { duration: EXIT, ease: EASE_OUT } }}
          transition={{ duration: ENTER, ease: EASE_OUT }}
          onAnimationStart={() => setMoving(true)}
          onAnimationComplete={() => setMoving(false)}
          className={moving ? "overflow-hidden" : undefined}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * Swaps one state for the next in place (reading, readable, can't read):
 * the old one fades out as the new one rises in, and the box eases to the
 * new height. Reduced motion keeps the fade.
 */
export const LinkStateSwap: FC<{ stateKey: string; children: ReactNode }> = ({
  stateKey,
  children,
}) => {
  const reduce = useReducedMotion();
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  const [moving, setMoving] = useState(false);

  useLayoutEffect(() => {
    const node = inner.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) =>
      setHeight(entry.borderBoxSize[0]?.blockSize ?? node.offsetHeight),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <motion.div
      animate={{ height }}
      transition={
        reduce ? { duration: 0 } : { duration: ENTER, ease: EASE_OUT }
      }
      onAnimationStart={() => setMoving(true)}
      onAnimationComplete={() => setMoving(false)}
      className={moving ? "relative overflow-hidden" : "relative"}
    >
      <div ref={inner}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={stateKey}
            initial={
              reduce
                ? { opacity: 0 }
                : { opacity: 0, y: 6, filter: "blur(2px)" }
            }
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{
              opacity: 0,
              ...(reduce ? {} : { y: -4, filter: "blur(2px)" }),
              transition: { duration: EXIT, ease: EASE_OUT },
            }}
            transition={{ duration: ENTER, ease: EASE_OUT }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
};
