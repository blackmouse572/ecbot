import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Drawer } from "vaul";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

/** Phones: Chat thử slides up over the agent page. Swipe down or tap outside to close it. */
export const TestChatSheet: FC<Props> = ({ open, onOpenChange, children }) => {
  const { t } = useTranslation();

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="bg-ui-bg-overlay fixed inset-0 z-50" />
        <Drawer.Content
          aria-describedby={undefined}
          className="bg-ui-bg-base fixed inset-x-0 bottom-0 z-50 flex h-[90dvh] flex-col rounded-t-xl outline-none"
        >
          <Drawer.Handle className="bg-ui-border-strong! mt-2 shrink-0" />
          <Drawer.Title className="sr-only">
            {t("chatbot.chat.heading")}
          </Drawer.Title>
          <div className="min-h-0 flex-1">{children}</div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
