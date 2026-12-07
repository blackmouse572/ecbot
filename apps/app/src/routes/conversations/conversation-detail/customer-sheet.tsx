import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Drawer } from "vaul";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

/** Phones: the customer panel slides up over the chat, which stays in view
 *  behind it. Swipe down, tap outside or go back to close it. */
export const CustomerSheet: FC<Props> = ({ open, onOpenChange, children }) => {
  const { t } = useTranslation();

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="bg-ui-bg-overlay fixed inset-0 z-50" />
        <Drawer.Content
          aria-describedby={undefined}
          className="bg-ui-bg-subtle fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-xl outline-none"
        >
          <Drawer.Handle className="bg-ui-border-strong! mt-2 shrink-0" />
          <Drawer.Title className="sr-only">
            {t("conversations.customer.panel.title")}
          </Drawer.Title>
          {/* The panel scrolls inside the sheet. */}
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
