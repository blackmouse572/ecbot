import { Button, toast } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  /** The toast this button sits in, closed once it is pressed. */
  toastId: string;
  onUndo: () => void;
};

/** Hoàn tác inside a toast, as its one primary action. */
export const UndoToastButton: FC<Props> = ({ toastId, onUndo }) => {
  const { t } = useTranslation();

  return (
    <Button
      size="small"
      variant="primary"
      className="mt-2"
      onClick={() => {
        onUndo();
        toast.dismiss(toastId);
      }}
    >
      {t("actions.undo")}
    </Button>
  );
};
