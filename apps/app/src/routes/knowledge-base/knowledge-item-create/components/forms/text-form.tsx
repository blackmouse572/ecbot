import { TipTapEditor } from "@/components/common/tiptap-editor";
import { Form } from "@repo/ui/common-components";
import type { FC } from "react";
import type { UseFormReturn } from "react-hook-form";
import type { KnowledgeItemCreateFormValues } from "../schema";
import { useTranslation } from "react-i18next";

interface TextFormProps {
  form: UseFormReturn<KnowledgeItemCreateFormValues>;
}

export const TextForm: FC<TextFormProps> = ({ form }) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      {/* Content/Text */}
      <Form.Field
        control={form.control}
        name="content"
        shouldUnregister
        render={({ field }) => (
          <Form.Item>
            <Form.Label>{t("knowledge_item.content")}</Form.Label>
            <Form.Control>
              <TipTapEditor
                value={field.value ?? ""}
                onChange={field.onChange}
                placeholder={t("knowledge_item.content_placeholder")}
                className="w-full"
              />
            </Form.Control>
            <Form.ErrorMessage />
            <Form.Hint>{t("knowledge_item.content_hint")}</Form.Hint>
          </Form.Item>
        )}
      />
    </div>
  );
};
