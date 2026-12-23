import { useMediaQuery } from "@/hooks/use-media-query";
import { Button, IconButton, clx } from "@medusajs/ui";
import { IconSquareCheck } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { PHONE_QUERY } from "../constants";

type Props = {
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
};

/**
 * "Chọn nhiều" for a card grid: cards hide their checkboxes until it is on,
 * so a short list reads as cards rather than a form. An icon on a phone.
 */
export const DataTableSelectToggle: FC<Props> = ({
  pressed,
  onPressedChange,
}) => {
  const { t } = useTranslation();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const label = t("general.selectMany");
  const pressedClass = pressed && "bg-ui-bg-base-pressed";

  if (isPhone) {
    return (
      <IconButton
        size="small"
        aria-label={label}
        aria-pressed={pressed}
        className={clx(pressedClass)}
        onClick={() => onPressedChange(!pressed)}
      >
        <IconSquareCheck size={15} />
      </IconButton>
    );
  }

  return (
    <Button
      size="small"
      variant="secondary"
      aria-pressed={pressed}
      className={clx(pressedClass)}
      onClick={() => onPressedChange(!pressed)}
    >
      <IconSquareCheck size={15} />
      {label}
    </Button>
  );
};
