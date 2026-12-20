import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { CheckMini, SquareTwoStack } from "@medusajs/icons";
import { Button, clx } from "@medusajs/ui";
import type { ComponentProps, FC } from "react";
import { useTranslation } from "react-i18next";

type CopyButtonProps = Omit<
  ComponentProps<typeof Button>,
  "onClick" | "children" | "value"
> & {
  /** The text that lands on the clipboard. */
  value: string;
  /** The button's label before copying, e.g. "Copy code". */
  label: string;
};

/**
 * A button that copies `value` and confirms on itself: the icon and label
 * turn into a check and "Copied" for a moment. After ReUI's "Copy button
 * with feedback"; both labels share one grid cell, so the button keeps its
 * width and nothing around it shifts.
 */
export const CopyButton: FC<CopyButtonProps> = ({
  value,
  label,
  className,
  ...buttonProps
}) => {
  const { t } = useTranslation();
  const { isCopied, copyToClipboard } = useCopyToClipboard({ timeout: 1500 });
  const copiedLabel = t("actions.copied");

  return (
    <Button
      {...buttonProps}
      type="button"
      aria-label={isCopied ? copiedLabel : label}
      className={className}
      onClick={() => copyToClipboard(value)}
    >
      {isCopied ? (
        <CheckMini aria-hidden className="text-ui-tag-green-icon" />
      ) : (
        <SquareTwoStack aria-hidden />
      )}
      <span className="grid">
        <span
          className={clx("col-start-1 row-start-1", isCopied && "invisible")}
        >
          {label}
        </span>
        <span
          aria-hidden
          className={clx("col-start-1 row-start-1", !isCopied && "invisible")}
        >
          {copiedLabel}
        </span>
      </span>
    </Button>
  );
};
