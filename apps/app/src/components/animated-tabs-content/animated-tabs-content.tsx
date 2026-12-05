import { EASE_OUT } from "@/libs/motion";
import { Tabs } from "@medusajs/ui";
import { motion } from "motion/react";
import type { FC, ReactNode } from "react";

const FADE_DURATION = 0.18;

type AnimatedTabsContentProps = {
  /** The value of the open tab. */
  value: string;
  /** The open tab's content. */
  children: ReactNode;
  /** Layout classes for the panel, such as `flex flex-col gap-y-3`. */
  className?: string;
};

/**
 * The content panel shared by tabbed pages. The open tab fades in; there is
 * no horizontal movement, so nothing is clipped and card borders and ring
 * shadows stay intact. A plain opacity fade is gentle enough for reduced
 * motion, so it needs no separate branch.
 */
export const AnimatedTabsContent: FC<AnimatedTabsContentProps> = ({
  value,
  children,
  className,
}) => (
  <Tabs.Content value={value} className="w-full">
    <motion.div
      key={value}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: FADE_DURATION, ease: EASE_OUT }}
      className={className}
    >
      {children}
    </motion.div>
  </Tabs.Content>
);
