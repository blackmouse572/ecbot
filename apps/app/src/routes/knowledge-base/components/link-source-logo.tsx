import { clx } from "@medusajs/ui";
import { IconExclamationMark, IconLoader2, IconX } from "@tabler/icons-react";
import { EASE_OUT } from "@/libs/motion";
import { AnimatePresence, motion } from "motion/react";
import type { FC } from "react";
import { ToolLogo } from "@/routes/tools/components/tool-logo";
import { KB_LINK_PROVIDERS, type KbLinkProvider } from "../constants";

/** The small state mark on a shared file's logo, bottom right. */
export type LinkLogoBadge = "reading" | "error" | "warning";

type Props = {
  provider: KbLinkProvider;
  size?: "2xsmall" | "small" | "large";
  badge?: LinkLogoBadge;
};

const BADGE_STYLE: Record<LinkLogoBadge, string> = {
  reading: "bg-ui-bg-base text-ui-fg-interactive",
  error: "bg-ui-tag-red-icon text-ui-fg-on-color",
  warning: "bg-ui-tag-orange-icon text-ui-fg-on-color",
};

/**
 * A shared file's app logo (Google Sheets, Docs, Slides) on the tool logo
 * tile, with its state as a small mark at the bottom right instead of an
 * alert icon (Doop G2).
 */
export const LinkSourceLogo: FC<Props> = ({
  provider,
  size = "large",
  badge,
}) => {
  const { name, logo } = KB_LINK_PROVIDERS[provider];
  const small = size === "2xsmall";

  return (
    <span className="relative inline-flex shrink-0">
      <ToolLogo name={name} logo={logo} size={size} />
      {/* The mark pops in and out as the state changes. */}
      <AnimatePresence initial={false}>
        {badge && !small && (
          <motion.span
            key={badge}
            data-testid={`link-logo-badge-${badge}`}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.15, ease: EASE_OUT }}
            className={clx(
              "shadow-borders-base absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full",
              BADGE_STYLE[badge],
            )}
          >
            {badge === "reading" ? (
              <IconLoader2 size={12} stroke={2.5} className="animate-spin" />
            ) : badge === "error" ? (
              <IconX size={10} stroke={3} />
            ) : (
              <IconExclamationMark size={10} stroke={3} />
            )}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
};
