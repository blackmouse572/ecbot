import { XMark } from "@medusajs/icons";
import { Button, Heading, IconButton, clx } from "@medusajs/ui";
import { motion, useReducedMotion } from "motion/react";
import { Dialog } from "radix-ui";
import { useContext, useRef, type FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Dither } from "@/components/common/dither/dither";
import { ChangelogOpenContext } from "@/components/changelog/changelog-open-context";
import { Confetti } from "@/components/guide/confetti";
import type { NotificationItem } from "@/hooks/api/notifications";
import { TokenCreditAmount } from "./token-credit-amount";
import { TokenCreditNote } from "./token-credit-note";

interface TokenCreditDialogProps {
  notification: NotificationItem;
  /** Burst of confetti: on the first showing, not when reopened from the bell. */
  celebrate?: boolean;
  /** Called once it closes, however it closed. */
  onClose: () => void;
}

/** Tokens our team added, with the note that came with them. */
export const TokenCreditDialog: FC<TokenCreditDialogProps> = ({
  notification,
  celebrate = false,
  onClose,
}) => {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const doneRef = useRef<HTMLButtonElement>(null);
  // Stacked over What's new: that dialog's overlay already dims the page.
  const stacked = useContext(ChangelogOpenContext);
  const { amount, note } = notification.metadata?.data ?? {};
  const usageUrl = notification.metadata?.actionUrl;

  return (
    <Dialog.Root defaultOpen onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        {!stacked && (
          <Dialog.Overlay className="bg-ui-bg-overlay fixed inset-0 z-50" />
        )}
        <Dialog.Content
          aria-describedby={undefined}
          // Focus "Got it", not the close button, so no ring shows on open.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            doneRef.current?.focus({ preventScroll: true });
          }}
          className={clx(
            "fixed left-1/2 z-50 w-[min(520px,calc(100vw-2rem))] -translate-x-1/2 outline-none",
            stacked ? "top-34" : "top-24",
          )}
        >
          <motion.div
            initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", duration: 0.3, bounce: 0 }}
            className="bg-ui-bg-base shadow-elevation-modal flex max-h-[calc(100dvh-12rem)] flex-col overflow-hidden rounded-2xl"
          >
            <div className="border-ui-border-base flex items-center justify-between border-b px-5 py-4">
              <Dialog.Title asChild>
                <Heading level="h2">{t("tokenCredit.title")}</Heading>
              </Dialog.Title>
              <Dialog.Close asChild>
                <IconButton
                  size="small"
                  variant="transparent"
                  aria-label={t("actions.close")}
                >
                  <XMark className="text-ui-fg-muted" />
                </IconButton>
              </Dialog.Close>
            </div>
            <div className="flex min-h-0 flex-col gap-y-5 overflow-y-auto px-5 pt-6 pb-5">
              {/* Edge to edge, header line to divider, so the dots end on a
                  line, never in white space. Corners only: the number sits
                  centred between them. */}
              <div className="border-ui-border-base relative isolate -mx-5 -mt-6 border-b px-5 pt-10 pb-8">
                <Dither tone="green" cx="100%" cy="0" rx={220} ry={90} />
                <Dither tone="green" cx="0" cy="100%" rx={160} ry={64} />
                <TokenCreditAmount amount={amount} />
              </div>
              <div className="flex flex-col gap-y-2">
                <span className="txt-compact-xsmall-plus text-ui-fg-muted">
                  {t("tokenCredit.noteLabel")}
                </span>
                <TokenCreditNote note={note} />
              </div>
            </div>
            <div className="border-ui-border-base flex justify-end gap-x-2 border-t px-5 py-3">
              {usageUrl && (
                <Button size="small" variant="secondary" asChild>
                  <Link to={usageUrl} onClick={onClose}>
                    {t("tokenCredit.viewUsage")}
                  </Link>
                </Button>
              )}
              <Button ref={doneRef} size="small" onClick={onClose}>
                {t("tokenCredit.done")}
              </Button>
            </div>
          </motion.div>
        </Dialog.Content>
        {celebrate && <Confetti />}
      </Dialog.Portal>
    </Dialog.Root>
  );
};
