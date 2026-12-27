import { AnimatedItem } from "@/components/animated-list";
import {
  type AiProviderResponseDto,
  useDeleteAiProvider,
} from "@/hooks/api/ai-providers";
import { readApiError } from "@/libs/api-error";
import { EllipsisHorizontal, PencilSquare, Trash } from "@medusajs/icons";
import { IconButton, StatusBadge, Text, toast, usePrompt } from "@medusajs/ui";
import { ActionMenu } from "@repo/ui/common-components";
import { AnimatePresence } from "motion/react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { AiProviderLogo } from "./ai-provider-logo";

type Props = {
  providers: AiProviderResponseDto[];
  onEdit: (provider: AiProviderResponseDto) => void;
};

/**
 * The providers saved on this server, one row each. Saved means tested, so
 * every row is usable; a provider set in the server's env file can't be
 * changed here and has no menu.
 */
export const AiProviderList: FC<Props> = ({ providers, onEdit }) => {
  const { t } = useTranslation();
  const prompt = usePrompt();
  const remove = useDeleteAiProvider();

  const handleDelete = async (provider: AiProviderResponseDto) => {
    const confirmed = await prompt({
      title: t("app.setup.ai.list.delete.title", { name: provider.name }),
      description: t("app.setup.ai.list.delete.description"),
      variant: "danger",
      confirmText: t("actions.delete"),
      cancelText: t("actions.cancel"),
    });
    if (!confirmed || !provider.id) return;
    try {
      await remove.mutateAsync(provider.id);
    } catch (cause) {
      toast.error(
        readApiError(cause).message ?? t("app.setup.ai.list.delete.error"),
      );
    }
  };

  return (
    <ul className="divide-ui-border-base divide-y">
      <AnimatePresence initial={false}>
        {providers.map((provider) => (
          <AnimatedItem key={provider.slug} variant="row">
            <div className="flex items-center gap-x-3 px-4 py-3">
              <AiProviderLogo kind={provider.kind} />
              <div className="min-w-0 flex-1">
                <Text size="small" weight="plus" className="truncate">
                  {provider.name}
                </Text>
                <Text size="xsmall" className="text-ui-fg-subtle">
                  {provider.source === "ENV" ? (
                    t("app.setup.ai.list.fromEnv")
                  ) : provider.keyLast4 ? (
                    <span className="font-mono">…{provider.keyLast4}</span>
                  ) : (
                    t("app.setup.ai.list.noKey")
                  )}
                  {provider.kind === "OPENAI_COMPATIBLE" &&
                    ` · ${t("app.setup.ai.list.compatible")}`}
                </Text>
              </div>
              <StatusBadge color="green" className="shrink-0">
                {t("app.setup.ai.list.usable")}
              </StatusBadge>
              {provider.source === "DATABASE" && (
                <ActionMenu
                  groups={[
                    {
                      actions: [
                        {
                          icon: <PencilSquare />,
                          label: t("app.setup.ai.list.editKey"),
                          onClick: () => onEdit(provider),
                        },
                      ],
                    },
                    {
                      actions: [
                        {
                          icon: <Trash />,
                          label: t("actions.delete"),
                          onClick: () => void handleDelete(provider),
                        },
                      ],
                    },
                  ]}
                >
                  <IconButton
                    size="small"
                    variant="transparent"
                    aria-label={t("app.setup.ai.list.actions", {
                      name: provider.name,
                    })}
                  >
                    <EllipsisHorizontal />
                  </IconButton>
                </ActionMenu>
              )}
            </div>
          </AnimatedItem>
        ))}
      </AnimatePresence>
    </ul>
  );
};
