import { type AiModelJob, useAiJobModels } from "@/hooks/api/ai-providers";
import { ModelCombobox, type ModelOption } from "@repo/ui/common-components";
import { type FC, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { modelName } from "../utils";

type Props = {
  job: AiModelJob;
  /** The saved model; empty while the server default applies. */
  value?: string;
  /** The provider the job runs on now, shown before the list loads. */
  providerName?: string;
  disabled?: boolean;
  onChange: (model: string) => void;
};

/**
 * The shared model picker over every provider that can do this job, one
 * group per provider (the same picker as the agent page).
 */
export const AiModelPicker: FC<Props> = ({
  job,
  value,
  providerName,
  disabled,
  onChange,
}) => {
  const { t } = useTranslation(undefined, {
    keyPrefix: "settings.server.ai.features",
  });
  const { groups, isLoading } = useAiJobModels(job);

  const models = useMemo(() => {
    const options: ModelOption[] = groups.flatMap((group) =>
      group.models.map(({ id, name }) => ({ id, name, provider: group.name })),
    );
    // Until the lists load (or if one fails), the saved model still shows.
    if (value && !options.some((option) => option.id === value)) {
      options.unshift({
        id: value,
        name: modelName(value),
        provider: providerName ?? "",
      });
    }
    return options;
  }, [groups, value, providerName]);

  return (
    <ModelCombobox
      models={models}
      isLoading={isLoading}
      value={value}
      onChange={onChange}
      disabled={disabled}
      placeholder={value ? undefined : t("serverDefault")}
      aria-label={t(`rows.${job}`)}
      labels={{
        search: t("model.search"),
        open: t("model.open"),
        loading: t("model.loading"),
        empty: t("model.empty"),
      }}
    />
  );
};
