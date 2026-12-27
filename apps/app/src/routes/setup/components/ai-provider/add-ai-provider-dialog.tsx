import type {
  AiProviderKind,
  AiProviderResponseDto,
} from "@/hooks/api/ai-providers";
import { EASE_OUT } from "@/libs/motion";
import { ArrowLeft, XMark } from "@medusajs/icons";
import { Heading, IconButton, Text } from "@medusajs/ui";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Dialog } from "radix-ui";
import { type FC, useState } from "react";
import { useTranslation } from "react-i18next";
import { AiProviderForm } from "./ai-provider-form";
import { AiProviderKindPicker } from "./ai-provider-kind-picker";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Set to change a saved provider's key: the dialog opens on its form. */
  provider?: AiProviderResponseDto;
};

/**
 * Adds an AI provider in two steps: pick where the key comes from, then
 * enter it. Lưu tests the key and saves it; on success the dialog closes and
 * the list behind it shows the new row. Shared by first-run setup and
 * Settings › Máy chủ này › AI.
 */
export const AddAiProviderDialog: FC<Props> = ({
  open,
  onOpenChange,
  provider,
}) => {
  // Each opening starts fresh on step 1, but the content stays mounted while
  // the dialog animates closed (no empty box on the way out).
  const [opening, setOpening] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpening((count) => count + 1);
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="bg-ui-bg-overlay data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 fixed inset-0 z-50 duration-200 ease-out" />
        <Dialog.Content
          aria-describedby={undefined}
          className="bg-ui-bg-base shadow-elevation-modal data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 motion-reduce:data-[state=open]:zoom-in-100 motion-reduce:data-[state=closed]:zoom-out-100 fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[560px] -translate-1/2 flex-col overflow-hidden rounded-xl duration-200 ease-out outline-none"
        >
          <Steps
            key={opening}
            provider={provider}
            onClose={() => onOpenChange(false)}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

const Steps: FC<{ provider?: AiProviderResponseDto; onClose: () => void }> = ({
  provider,
  onClose,
}) => {
  const { t } = useTranslation(undefined, { keyPrefix: "app.setup.ai" });
  const reduce = useReducedMotion();
  const [kind, setKind] = useState<AiProviderKind | undefined>(provider?.kind);
  // Forward slides in from the right, back from the left.
  const [direction, setDirection] = useState(1);

  const choose = (next: AiProviderKind | undefined) => {
    setDirection(next ? 1 : -1);
    setKind(next);
  };
  const offset = reduce ? 0 : 16 * direction;

  return (
    <>
      <div className="border-ui-border-base flex items-center gap-x-2 border-b px-5 py-4">
        {kind && !provider && (
          <IconButton
            size="small"
            variant="transparent"
            aria-label={t("form.back")}
            onClick={() => choose(undefined)}
            className="-ml-1.5"
          >
            <ArrowLeft className="text-ui-fg-muted" />
          </IconButton>
        )}
        <div className="min-w-0 flex-1">
          <Dialog.Title asChild>
            <Heading level="h2">
              {provider
                ? t("dialog.editTitle", { name: provider.name })
                : kind
                  ? t(`kinds.${kind}.title`)
                  : t("dialog.title")}
            </Heading>
          </Dialog.Title>
          {!kind && (
            <Text size="small" className="text-ui-fg-subtle">
              {t("dialog.description")}
            </Text>
          )}
        </div>
        <Dialog.Close asChild>
          <IconButton
            size="small"
            variant="transparent"
            aria-label={t("dialog.close")}
          >
            <XMark className="text-ui-fg-muted" />
          </IconButton>
        </Dialog.Close>
      </div>
      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.div
          key={kind ?? "pick"}
          initial={{ opacity: 0, x: offset }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -offset, transition: { duration: 0.12 } }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          className="flex min-h-0 flex-col"
        >
          {kind ? (
            <AiProviderForm
              kind={kind}
              provider={provider}
              onBack={provider ? onClose : () => choose(undefined)}
              onDone={onClose}
            />
          ) : (
            <div className="overflow-y-auto p-5">
              <AiProviderKindPicker onSelect={choose} />
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </>
  );
};
