import type { ToolRunResponseDto } from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { XMark } from "@medusajs/icons";
import { Button, Heading, IconButton } from "@medusajs/ui";
import { Dialog } from "radix-ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ROUTES } from "../../../constants";
import { ToolRunFields } from "./tool-run-fields";

type Props = {
  /** The run to show; the dialog is closed while this is null. */
  run: ToolRunResponseDto | null;
  agentName: string;
  onClose: () => void;
};

/** One run in full: when, which agent, what it sent, how long, and why it
 * failed. The tool's answer stays out: it can hold customer data. */
export const ToolRunDialog: FC<Props> = ({ run, agentName, onClose }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();

  return (
    <Dialog.Root open={!!run} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="bg-ui-bg-overlay fixed inset-0 z-50" />
        <Dialog.Content className="bg-ui-bg-base shadow-elevation-modal fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[520px] -translate-1/2 flex-col overflow-hidden rounded-lg outline-none">
          <div className="flex items-center justify-between gap-x-4 border-b px-6 py-4">
            <Dialog.Title asChild>
              <Heading level="h2">{t("tools.details.run.title")}</Heading>
            </Dialog.Title>
            <Dialog.Description className="sr-only">
              {t("tools.details.run.description")}
            </Dialog.Description>
            <Dialog.Close asChild>
              <IconButton
                size="small"
                variant="transparent"
                aria-label={t("actions.close")}
              >
                <XMark />
              </IconButton>
            </Dialog.Close>
          </div>
          {run && <ToolRunFields run={run} agentName={agentName} />}
          <div className="flex justify-end gap-x-2 border-t px-6 py-4">
            {run?.conversationId && (
              <Button size="small" variant="secondary" asChild>
                <Link
                  to={`/${workspaceSlug}/${ROUTES.Conversations}/${run.conversationId}`}
                >
                  {t("tools.details.runs.openConversation")}
                </Link>
              </Button>
            )}
            <Dialog.Close asChild>
              <Button size="small" variant="secondary">
                {t("actions.close")}
              </Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
