import {
  type AiFeatureJob,
  type AiProviderFeatureResponseDto,
  useUpdateAiJobModel,
} from "@/hooks/api/ai-providers";
import { readApiError } from "@/libs/api-error";
import { StatusBadge, Text, Tooltip, toast } from "@medusajs/ui";
import type { Icon } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { AI_FEATURE_STATE_COLOR } from "../constants";
import { modelName } from "../utils";
import { AiModelPicker } from "./ai-model-picker";

type Props = {
  job: AiFeatureJob;
  Icon: Icon;
  feature?: AiProviderFeatureResponseDto;
  /** The extraction model's row: what decisions run on as a fallback. */
  extract?: AiProviderFeatureResponseDto;
  providerName?: string;
};

/**
 * One feature: what it runs on and whether it is on, on its fallback, or
 * off. The reason lives in the badge's tooltip, never as a sentence.
 */
export const AiFeatureRow: FC<Props> = ({
  job,
  Icon,
  feature,
  extract,
  providerName,
}) => {
  const { t } = useTranslation(undefined, {
    keyPrefix: "settings.server.ai.features",
  });
  const update = useUpdateAiJobModel();
  const state = feature?.state ?? "OFF";

  const onModelChange = async (model: string) => {
    if (job === "KNOWLEDGE_SEARCH" || model === feature?.model) return;
    try {
      await update.mutateAsync({ job, model });
      toast.success(t("saved"));
    } catch (cause) {
      toast.error(readApiError(cause).message ?? t("saveFailed"));
    }
  };

  // The "using X instead" copy only while the fallback runs; a row that is
  // off says nothing can do it, whatever the API's reason code.
  const reason =
    state === "OFF"
      ? t("reason.NO_PROVIDER")
      : state === "FALLBACK" && feature?.reason === "NO_OPENROUTER"
        ? t(`reason.${job === "KNOWLEDGE_SEARCH" ? job : "DECISION_MODEL"}`)
        : undefined;

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-6 py-3">
      <Icon
        size={16}
        stroke={1.5}
        aria-hidden
        className="text-ui-fg-subtle shrink-0"
      />
      <Text size="small" weight="plus" className="min-w-0 flex-1 truncate">
        {t(`rows.${job}`)}
        {job === "CHAT_MODEL" && (
          <span className="text-ui-fg-muted font-normal"> {t("default")}</span>
        )}
      </Text>
      {/* Phones: the picker drops to its own line under the name. */}
      <div className="order-last w-full pl-7 sm:order-none sm:w-[220px] sm:shrink-0 sm:pl-0">
        {job !== "KNOWLEDGE_SEARCH" && state === "ON" ? (
          <AiModelPicker
            job={job}
            value={feature?.model}
            providerName={providerName}
            disabled={update.isPending}
            onChange={(model) => void onModelChange(model)}
          />
        ) : (
          <Text
            size="small"
            className="text-ui-fg-muted flex h-8 items-center truncate px-2"
          >
            {job === "KNOWLEDGE_SEARCH"
              ? t(state === "ON" ? "searchByMeaning" : "searchByKeyword")
              : state === "FALLBACK" && extract?.model
                ? modelName(extract.model)
                : t("noModel")}
          </Text>
        )}
      </div>
      <div className="flex w-[88px] shrink-0 justify-end">
        <ConditionalReason reason={reason}>
          {/* A new key on state change replays the swap-in. */}
          <StatusBadge
            key={state}
            color={AI_FEATURE_STATE_COLOR[state]}
            className="animate-subtle-in"
          >
            {t(`state.${state}`)}
          </StatusBadge>
        </ConditionalReason>
      </div>
    </li>
  );
};

const ConditionalReason: FC<{
  reason?: string;
  children: React.ReactElement;
}> = ({ reason, children }) =>
  reason ? (
    <Tooltip content={reason} side="top">
      {children}
    </Tooltip>
  ) : (
    children
  );
