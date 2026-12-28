import { NoteTextarea } from "@/components/common/note-textarea";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Form } from "@repo/ui/common-components";
import type { UseFormReturn } from "react-hook-form";
import type { KnowledgeItemCreateFormValues } from "../schema";
import { KB_URL_MAX_PAGES } from "../../../constants";
import { Input } from "@medusajs/ui";
import { LinkReveal } from "../../../components/link-motion";

interface UrlFormProps {
  form: UseFormReturn<KnowledgeItemCreateFormValues>;
  /**
   * The pasted link is a shared file (Google Sheets, Docs, Slides): what it
   * holds shows under the field, and there are no pages to pick.
   */
  linkResult?: ReactNode;
}

export const UrlForm: FC<UrlFormProps> = ({ form, linkResult }) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      {/* URL */}
      <Form.Field
        control={form.control}
        name="content"
        shouldUnregister
        render={({ field }) => (
          <Form.Item>
            <Form.Label>{t("knowledge_item.url")}</Form.Label>
            <Form.Control>
              <Input {...field} type="url" placeholder="https://example.com" />
            </Form.Control>
            <Form.Hint>{t("knowledge_item.url_hint")}</Form.Hint>
            <Form.ErrorMessage />
          </Form.Item>
        )}
      />
      <LinkReveal show={!!linkResult}>{linkResult}</LinkReveal>

      {/* How many pages of the site to read; a shared file has none. */}
      <LinkReveal show={!linkResult}>
        <Form.Field
          control={form.control}
          name="metadata.maxPages"
          shouldUnregister
          defaultValue={1}
          render={({ field }) => (
            <Form.Item>
              <Form.Label>{t("knowledge_item.max_pages")}</Form.Label>
              <Form.Control>
                <Input
                  {...field}
                  value={field.value ?? ""}
                  onChange={(event) =>
                    field.onChange(
                      event.target.value === ""
                        ? undefined
                        : event.target.valueAsNumber,
                    )
                  }
                  type="number"
                  min={1}
                  max={KB_URL_MAX_PAGES}
                  step={1}
                />
              </Form.Control>
              <Form.Hint>
                {t("knowledge_item.max_pages_hint", { max: KB_URL_MAX_PAGES })}
              </Form.Hint>
              <Form.ErrorMessage />
            </Form.Item>
          )}
        />
      </LinkReveal>

      {/* Description/Notes */}
      <Form.Field
        control={form.control}
        name="metadata.content"
        shouldUnregister
        render={({ field }) => (
          <Form.Item>
            <Form.Label optional>{t("knowledge_item.description")}</Form.Label>
            <Form.Control>
              <NoteTextarea
                {...field}
                value={field.value as string}
                placeholder={t("knowledge_item.description_placeholder")}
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
