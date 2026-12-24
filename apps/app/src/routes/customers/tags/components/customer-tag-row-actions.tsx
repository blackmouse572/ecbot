import {
  useDeleteCustomerTag,
  type CustomerTagGetResponseDto,
} from "@/hooks/api/customer-tags";
import { useUndoableDelete } from "@/hooks/use-undoable-delete";
import { Pencil, Trash } from "@medusajs/icons";
import { ActionMenu } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  tag: CustomerTagGetResponseDto;
  onEdit: (tag: CustomerTagGetResponseDto) => void;
};

export const CustomerTagRowActions: FC<Props> = ({ tag, onEdit }) => {
  const { t } = useTranslation();
  const deleteMutation = useDeleteCustomerTag();
  const { remove } = useUndoableDelete();

  // Restorable: it goes at once with Hoàn tác, no confirm (DESIGN.md).
  const handleDelete = () =>
    remove({
      id: tag.id,
      message: t("settings.customerTags.toast.deletedNamed", {
        name: tag.name,
      }),
      commit: () => deleteMutation.mutateAsync(tag.id),
      failedMessage: t("settings.customerTags.toast.deleteFailed"),
    });

  return (
    <ActionMenu
      groups={[
        {
          actions: [
            {
              icon: <Pencil />,
              label: t("actions.edit"),
              onClick: () => onEdit(tag),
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
  );
};
