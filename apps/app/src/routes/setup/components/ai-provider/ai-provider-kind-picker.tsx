import type { AiProviderKind } from "@/hooks/api/ai-providers";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { AI_PROVIDER_KINDS } from "../../constants";
import { AiProviderLogo } from "./ai-provider-logo";

/** Step 1 of adding a provider: one tile per kind, like the channel picker. */
export const AiProviderKindPicker: FC<{
  onSelect: (kind: AiProviderKind) => void;
}> = ({ onSelect }) => {
  const { t } = useTranslation(undefined, { keyPrefix: "app.setup.ai.kinds" });

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {AI_PROVIDER_KINDS.map(({ kind }, index) => (
        <button
          key={kind}
          type="button"
          onClick={() => onSelect(kind)}
          // Tiles settle in one after another the first time the picker opens.
          style={{ animationDelay: `${index * 30}ms` }}
          className="animate-reveal border-ui-border-base bg-ui-bg-base hover:bg-ui-bg-base-hover focus-visible:ring-ui-border-interactive flex items-center gap-x-3 rounded-lg border p-4 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          <AiProviderLogo kind={kind} />
          <div className="min-w-0">
            <Text size="small" weight="plus">
              {t(`${kind}.name`)}
            </Text>
            <Text size="xsmall" className="text-ui-fg-subtle">
              {t(`${kind}.description`)}
            </Text>
          </div>
        </button>
      ))}
    </div>
  );
};
