import i18n from "@/i18n";
import z from "zod";
import {
  KB_DOCUMENT_MIMES,
  KB_FILE_MAX_BYTES,
  KB_IMAGE_MIMES,
  KB_MAX_FILES,
  KB_URL_MAX_PAGES,
} from "../../constants";

// Form schemas for each type
const baseSchema = z.object({
  title: z.string().min(1),
  content: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

const isKnowledgeFile = (file: File) =>
  [...KB_DOCUMENT_MIMES, ...KB_IMAGE_MIMES].includes(file.type) &&
  file.size <= KB_FILE_MAX_BYTES;

// Each picked file becomes its own item named after it, so there is no title.
const createFileSchema = () =>
  z.object({
    tags: z.array(z.string()).optional(),
    files: z
      .array(z.object({ id: z.string(), url: z.string(), file: z.file() }), {
        error: i18n.t("knowledge_item.media.required"),
      })
      .min(1, { error: i18n.t("knowledge_item.media.required") })
      .max(KB_MAX_FILES, {
        error: i18n.t("knowledge_item.media.too_many", {
          count: KB_MAX_FILES,
        }),
      })
      .refine((files) => files.every(({ file }) => isKnowledgeFile(file)), {
        error: i18n.t("knowledge_item.media.invalid"),
      }),
    // Whether the agent may send these files to customers.
    sendable: z.boolean().optional(),
  });

type FileSchema = z.infer<ReturnType<typeof createFileSchema>>;

const createUrlSchema = () =>
  baseSchema.extend({
    // Explicit shape (not z.record) so an unset description validates as
    // undefined, not as a record entry requiring a string value.
    metadata: z
      .object({
        content: z.string().optional(),
        // 1 reads only this page; more follows links on the same site.
        maxPages: z.number().int().min(1).max(KB_URL_MAX_PAGES).optional(),
      })
      .optional(),
  });

type UrlSchema = z.infer<ReturnType<typeof createUrlSchema>>;

const createTextSchema = () => baseSchema;

type TextSchema = z.infer<ReturnType<typeof createTextSchema>>;

/**
 * One stable shape for `useForm`. The active schema swaps with the selected
 * type but the form instance does not, so every variant-only field is optional
 * here and validated by whichever schema is live.
 */
type KnowledgeItemCreateFormValues = TextSchema &
  Partial<Pick<FileSchema, "files" | "sendable">> &
  Partial<Pick<UrlSchema, "metadata">> & {
    type: "FILE" | "URL" | "TEXT";
  };

export { createFileSchema, createUrlSchema, createTextSchema };
export type {
  FileSchema,
  UrlSchema,
  TextSchema,
  KnowledgeItemCreateFormValues,
};

/** Where one picked file is in its upload. */
export type FileUpload = {
  status: "uploading" | "done" | "failed";
  progress: number;
};
