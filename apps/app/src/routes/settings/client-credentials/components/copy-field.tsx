import { CheckCircleSolid, SquareTwoStack } from "@medusajs/icons";
import { IconButton, Text, clx, toast } from "@medusajs/ui";
import { type CodeLanguage, CodeView } from "@repo/ui/components";
import { useState } from "react";
import { useTranslation } from "react-i18next";

interface CopyFieldProps {
  label: string;
  value: string;
  /** Shown instead of `value` when the copied text differs from the display. */
  display?: string;
  /** Shows the value as coloured code in this language. */
  lang?: CodeLanguage;
  onCopied?: () => void;
}

/** A labelled read-only value with a copy button. */
export const CopyField = ({
  label,
  value,
  display,
  lang,
  onCopied,
}: CopyFieldProps) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(t("settings.clientCredentials.reveal.copied"));
      onCopied?.();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-y-1">
      <Text size="small" weight="plus">
        {label}
      </Text>
      <div
        className={clx(
          "flex gap-x-2",
          lang
            ? "items-start"
            : "bg-ui-bg-subtle items-center rounded-md border p-2",
        )}
      >
        {lang ? (
          <CodeView
            code={display ?? value}
            lang={lang}
            className="min-w-0 flex-1"
          />
        ) : (
          <code className="min-w-0 flex-1 break-all font-mono text-xs">
            {display ?? value}
          </code>
        )}
        <IconButton
          type="button"
          size="small"
          variant="transparent"
          onClick={handleCopy}
          aria-label={`${t("settings.clientCredentials.reveal.copy")} ${label}`}
        >
          {copied ? <CheckCircleSolid /> : <SquareTwoStack />}
        </IconButton>
      </div>
    </div>
  );
};
