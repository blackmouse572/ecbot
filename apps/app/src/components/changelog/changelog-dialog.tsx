import { XMark } from "@medusajs/icons";
import { Button, Heading, IconButton, clx } from "@medusajs/ui";
import { Dialog } from "radix-ui";
import { type FC, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Drawer } from "vaul";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useMediaQuery } from "@/hooks/use-media-query";
import { ChangelogList } from "./changelog-list";
import { ChangelogScroll } from "./changelog-scroll";
import { PUSHED_BACK, PUSHED_BACK_MOTION } from "./constants";

interface ChangelogDialogProps {
  open: boolean;
  /** Another dialog is stacked on top: step back behind it. */
  pushedBack?: boolean;
  /** Called once it closes, however it closed. */
  onClose: () => void;
}

/** What's new: a centred dialog, or a bottom sheet on phones. */
export const ChangelogDialog: FC<ChangelogDialogProps> = ({
  open,
  pushedBack = false,
  onClose,
}) => {
  const { t } = useTranslation();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const doneRef = useRef<HTMLButtonElement>(null);
  const onOpenChange = (next: boolean) => !next && onClose();
  const done = (
    <Button
      ref={doneRef}
      size="small"
      className="max-sm:w-full"
      onClick={onClose}
    >
      {t("changelog.done")}
    </Button>
  );

  if (isPhone) {
    return (
      <Drawer.Root open={open} onOpenChange={onOpenChange}>
        <Drawer.Portal>
          <Drawer.Overlay className="bg-ui-bg-overlay fixed inset-0 z-50" />
          <Drawer.Content
            aria-describedby={undefined}
            className={clx(
              "bg-ui-bg-base fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-xl outline-none",
              PUSHED_BACK_MOTION,
              pushedBack && PUSHED_BACK,
            )}
          >
            <Drawer.Handle className="bg-ui-border-strong! mt-2 shrink-0" />
            <Drawer.Title asChild>
              <Heading level="h2" className="px-4 pt-3">
                {t("changelog.title")}
              </Heading>
            </Drawer.Title>
            <ChangelogScroll className="px-4">
              <ChangelogList onNavigate={onClose} />
            </ChangelogScroll>
            <div className="border-ui-border-base border-t px-4 pt-3 pb-6">
              {done}
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="bg-ui-bg-overlay fixed inset-0 z-50" />
        <Dialog.Content
          aria-describedby={undefined}
          // No overflow-hidden: with the rounded corners it makes Chromium
          // drop the edge blur's mask (see ScrollEdgeBlur).
          // Focus "Got it", not the close button, so no ring shows on open.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            doneRef.current?.focus({ preventScroll: true });
          }}
          className={clx(
            "bg-ui-bg-base shadow-elevation-modal fixed top-24 left-1/2 z-50 flex max-h-[calc(100dvh-12rem)] w-[min(520px,calc(100vw-2rem))] -translate-x-1/2 flex-col rounded-2xl outline-none",
            PUSHED_BACK_MOTION,
            pushedBack && PUSHED_BACK,
          )}
        >
          <div className="border-ui-border-base flex items-center justify-between border-b px-5 py-4">
            <Dialog.Title asChild>
              <Heading level="h2">{t("changelog.title")}</Heading>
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
          <ChangelogScroll className="px-5">
            <ChangelogList onNavigate={onClose} />
          </ChangelogScroll>
          <div className="border-ui-border-base flex justify-end border-t px-5 py-3">
            {done}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
