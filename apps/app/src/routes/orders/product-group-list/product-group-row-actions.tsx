import {
  useDeleteProductGroup,
  type ProductGroupGetResponseDto,
} from "@/hooks/api/product-groups";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useUndoableDelete } from "@/hooks/use-undoable-delete";
import { PencilSquare, Trash } from "@medusajs/icons";
import { ActionMenu } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

/** A group row's ⋯ menu: edit, or delete (items keep their name; Hoàn tác for 10 s). */
export const ProductGroupRowActions: FC<{
  group: ProductGroupGetResponseDto;
}> = ({ group }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspaceSlug } = useWorkspaceParams();
  const { mutateAsync: deleteGroup } = useDeleteProductGroup(workspaceSlug);
  const { remove } = useUndoableDelete();

  // Restorable: it goes at once with Hoàn tác, no confirm (DESIGN.md).
  const handleDelete = () =>
    remove({
      id: group.id,
      message: t("orders.groups.delete.deletedNamed", { name: group.name }),
      commit: () => deleteGroup(group.id),
      failedMessage: t("orders.error"),
    });

  return (
    <div className="flex justify-end">
      <ActionMenu
        groups={[
          {
            actions: [
              {
                icon: <PencilSquare />,
                label: t("actions.edit"),
                onClick: () => navigate(`${group.id}/edit`),
              },
            ],
          },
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
