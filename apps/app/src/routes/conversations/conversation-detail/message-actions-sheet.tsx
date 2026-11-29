import { ArrowUturnLeft, SquareTwoStack } from "@medusajs/icons";
import { clx } from "@medusajs/ui";
import { motion } from "motion/react";
import { useEffect, type FC, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

const EDGE_PX = 12;
const EMOJI_BAR_PX = 56;
const MENU_PX = 104;

interface Props {
  /** Where the pressed bubble sits on screen. */
  anchor: DOMRect;
  align: "start" | "end";
  /** The lifted copy of the pressed bubble. */
  children: ReactNode;
  quickReactions?: readonly string[];
  onReact?: (emoji: string) => void;
  onReply?: () => void;
  onCopy?: () => void;
  onClose: () => void;
}

/** What a long-press on a message opens on a phone: the message lifted over
 *  a dimmed chat, quick emoji above it, and Reply / Copy below. */
export const MessageActionsSheet: FC<Props> = ({
  anchor,
  align,
  children,
  quickReactions,
  onReact,
  onReply,
  onCopy,
  onClose,
}) => {
  const { t } = useTranslation();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const above = quickReactions?.length ? EMOJI_BAR_PX : 0;
  const total = above + anchor.height + 8 + MENU_PX;
  // Keep the whole stack on screen, near where the finger was.
  const top = Math.max(
    EDGE_PX,
    Math.min(anchor.top - above, window.innerHeight - total - EDGE_PX),
  );

  const act = (fn?: () => void) => () => {
    fn?.();
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("conversations.reply.menu")}
      className="fixed inset-0 z-50"
    >
      <motion.div
        className="bg-ui-bg-overlay absolute inset-0 backdrop-blur-[2px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.15 }}
        onClick={onClose}
      />
      <motion.div
        className={clx(
          "absolute flex flex-col gap-2",
          align === "end" ? "items-end" : "items-start",
        )}
        style={{
          top,
          left: EDGE_PX,
          right: EDGE_PX,
        }}
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", duration: 0.3, bounce: 0 }}
      >
        {!!quickReactions?.length && (
          <div className="bg-ui-bg-base shadow-elevation-flyout flex items-center gap-0.5 rounded-full px-1.5 py-1">
            {quickReactions.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={act(() => onReact?.(emoji))}
                aria-label={t("conversations.reactions.quickReact", { emoji })}
                className="active:bg-ui-bg-base-pressed flex size-10 items-center justify-center rounded-full text-2xl"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
        <div className="max-w-[85%]">{children}</div>
        <div className="bg-ui-bg-base shadow-elevation-flyout w-56 overflow-hidden rounded-xl">
          {onReply && (
            <button
              type="button"
              onClick={act(onReply)}
              className="txt-medium active:bg-ui-bg-base-pressed flex w-full items-center justify-between px-4 py-3"
            >
              {t("conversations.reply.action")}
              <ArrowUturnLeft className="text-ui-fg-subtle" />
            </button>
          )}
          {onCopy && (
            <button
              type="button"
              onClick={act(onCopy)}
              className="txt-medium active:bg-ui-bg-base-pressed border-ui-border-base flex w-full items-center justify-between border-t px-4 py-3 first:border-t-0"
            >
              {t("actions.copy")}
              <SquareTwoStack className="text-ui-fg-subtle" />
            </button>
          )}
        </div>
      </motion.div>
    </div>,
    document.body,
  );
};
