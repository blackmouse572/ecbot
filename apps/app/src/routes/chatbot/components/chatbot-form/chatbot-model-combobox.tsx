import { useChatbotModels } from "@/hooks/api/chatbot";
import { ModelCombobox } from "@repo/ui/common-components";
import { type ComponentProps } from "react";
import { useTranslation } from "react-i18next";

type ChatbotModelComboboxProps = Omit<
  ComponentProps<typeof ModelCombobox>,
  "models" | "isLoading" | "labels"
>;

/** The agent's own model: the shared picker over the workspace's model list. */
export function ChatbotModelCombobox(props: ChatbotModelComboboxProps) {
  const { t } = useTranslation();
  const { models, isLoading } = useChatbotModels();

  return (
    <ModelCombobox
      {...props}
      models={models}
      isLoading={isLoading}
      labels={{
        search: t("chatbot.create.modelSearch"),
        open: t("chatbot.create.modelOpen"),
        loading: t("chatbot.create.modelsLoading"),
        empty: t("chatbot.create.modelsEmpty"),
      }}
    />
  );
}
