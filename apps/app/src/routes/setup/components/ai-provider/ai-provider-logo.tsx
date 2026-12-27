import type { AiProviderKind } from "@/hooks/api/ai-providers";
import { ProviderLogo } from "@repo/ui/common-components";
import { IconPlug } from "@tabler/icons-react";
import type { FC } from "react";
import { AI_PROVIDER_KINDS } from "../../constants";

/** A provider kind's logo on a small tile; a plug for OpenAI-compatible. */
export const AiProviderLogo: FC<{
  kind: AiProviderKind;
  size?: "base" | "small";
}> = ({ kind, size = "base" }) => {
  const logo = AI_PROVIDER_KINDS.find((item) => item.kind === kind)?.logo;

  return (
    <div
      className={
        size === "base"
          ? "border-ui-border-base bg-ui-bg-subtle flex size-10 shrink-0 items-center justify-center rounded-md border"
          : "flex size-5 shrink-0 items-center justify-center"
      }
    >
      {logo ? (
        <ProviderLogo provider={logo} size={size === "base" ? 22 : 18} />
      ) : (
        <IconPlug
          size={size === "base" ? 20 : 18}
          stroke={1.5}
          aria-hidden
          className="text-ui-fg-subtle"
        />
      )}
    </div>
  );
};
