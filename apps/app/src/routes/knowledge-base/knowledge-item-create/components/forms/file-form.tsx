import { NoteTextarea } from "@/components/common/note-textarea";
import { formatFileSize } from "@/utils";

import {
  FilePreview,
  FileUpload,
  Form,
  SwitchBox,
  type FileType,
} from "@repo/ui/common-components";
import type { FC } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import type { KnowledgeItemCreateFormValues } from "../schema";
import { fileTitle } from "./file-title";

interface FileFormProps {
  form: UseFormReturn<KnowledgeItemCreateFormValues>;
  isLoading?: boolean;
  uploadProgress?: number;
}

export const FileForm: FC<FileFormProps> = ({
  form,
  isLoading,
  uploadProgress = 0,
}) => {
  const { t } = useTranslation();
  // Only a PDF can be sent to customers (a menu, a price list).
  const isPdf = form.watch("file")?.file?.type === "application/pdf";
  const handleUploaded = (
    files: FileType[],
    onChange: (file: FileType | undefined) => void,
  ) => {
    const firstFile = files[0];
    onChange(firstFile);
    const currentTitle = form.getValues("title");
    const fileName = firstFile?.file?.name;
    if (!currentTitle?.trim() && fileName) {
      form.setValue("title", fileTitle(fileName), {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* File Upload */}
      <Form.Field
        control={form.control}
        name="file"
        shouldUnregister
        render={({ field, fieldState }) => (
          <Form.Item>
            <Form.Label>{t("knowledge_item.file")}</Form.Label>
            <Form.Control>
              <FileUpload
                label={t("knowledge_item.file")}
                hint={t("knowledge_item.file_hint")}
                multiple={false}
                hasError={!!fieldState.error}
                onUploaded={(files) => handleUploaded(files, field.onChange)}
                formats={[
                  "application/pdf",
                  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                  "text/plain",
                  "text/markdown",
                  "text/html",
                ]}
              />
            </Form.Control>
            {field.value && (
              <FilePreview
                filename={field.value.file.name}
                mime={field.value.file.type || field.value.file.name}
                description={formatFileSize(field.value.file.size)}
                loading={isLoading}
                progress={isLoading ? uploadProgress : undefined}
                onRemove={() => {
                  field.onChange(null);
                }}
              />
            )}
            <Form.ErrorMessage />
          </Form.Item>
        )}
      />

      {isPdf && (
        <SwitchBox
          control={form.control}
          name="sendable"
          label={t("knowledge_item.send.label")}
          description={t("knowledge_item.send.hint")}
          shouldUnregister
          className="animate-reveal"
        />
      )}

      {/* Description/Notes */}
      <Form.Field
        control={form.control}
        name="content"
        shouldUnregister
        render={({ field }) => (
          <Form.Item>
            <Form.Label optional>{t("knowledge_item.description")}</Form.Label>
            <Form.Control>
              <NoteTextarea
                {...field}
                placeholder={t("knowledge_item.file_description_placeholder")}
                rows={4}
              />
            </Form.Control>
            <Form.ErrorMessage />
          </Form.Item>
        )}
      />
    </div>
  );
};
