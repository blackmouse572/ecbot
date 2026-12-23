import {
  useDeleteTrackedLink,
  type TrackedLinkGetResponseDto,
} from "@/hooks/api/tracked-links";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { Trash } from "@medusajs/icons";
import { clx, toast, usePrompt } from "@medusajs/ui";
import { ActionMenu } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { SourceShareButton } from "../components/source-share-button";

/** A source row's Chia sẻ button and its ⋯ menu with Xóa. */
export const SourceRowActions: FC<{ link: TrackedLinkGetResponseDto }> = ({
  link,
}) => {
  const { t } = useTranslation();
  const prompt = usePrompt();
  const { workspaceSlug } = useWorkspaceParams();
  const { mutateAsync: remove } = useDeleteTrackedLink(workspaceSlug);
  const stopped = link.status === "STOPPED";

  const handleDelete = async () => {
    const confirmed = await prompt({
      title: t("customerSources.delete.title", { name: link.name }),
      description: t("customerSources.delete.description"),
      variant: "danger",
      confirmText: t("actions.delete"),
      cancelText: t("actions.cancel"),
    });

    if (!confirmed) return;

    try {
      await remove(link.id);
      toast.success(t("customerSources.delete.deleted"));
    } catch (error) {
      toast.error(readApiError(error).message ?? t("customerSources.error"));
    }
  };

  return (
    <div className="flex w-full items-center justify-end gap-x-2">
      <SourceShareButton
        link={link}
        // Kept in place (hidden) on a stopped source so the ⋯ menus line up.
        className={clx(stopped && "invisible")}
        hidden={stopped}
      />
      <ActionMenu
        groups={[
          {
            actions: [
              {
                icon: <Trash />,
                label: t("actions.delete"),
                onClick: handleDelete,
              },
            ],
          },
        ]}
      />
    </div>
  );
};
