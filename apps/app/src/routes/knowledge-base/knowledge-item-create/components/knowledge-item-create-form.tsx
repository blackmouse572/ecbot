import { RouteFocusModal, useRouteModal } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import { readApiError } from "@/libs/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Input, toast } from "@medusajs/ui";
import { ChipGroup, Form, type FileType } from "@repo/ui/common-components";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useEffect, useMemo, useRef, useState, type FC } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { useDebounceValue } from "usehooks-ts";
import { useTranslation } from "react-i18next";
import { z } from "zod/v4";
import {
  useCreateKnowledgeItem,
  useLinkKnowledgeItemToChatbots,
  useProcessKnowledgeItem,
} from "../../../../hooks/api";
import { useKnowledgeLinkCheck } from "../../../../hooks/api/knowledge-base";
import { LinkCheckResult } from "../../components/link-check-result";
import { providerFromUrl } from "../../utils/link-source";
import { FileForm, TextForm, UrlForm } from "./forms";
import { fileTitle } from "./forms/file-title";
import { KnowledgeItemTypeSelector } from "./knowledge-item-type-selector/index";
import { KnowledgeItemTypeEnum } from "./knowledge-item-type-selector/knowledge-item-type-selector";
import {
  createFileSchema,
  createTextSchema,
  createUrlSchema,
  type FileUpload,
  type KnowledgeItemCreateFormValues,
} from "./schema";
import { runWithLimit } from "./run-with-limit";
import {
  KB_IMAGE_MIMES,
  KB_LINK_CHECK_DEBOUNCE_MS,
  KB_UPLOAD_CONCURRENCY,
} from "../../constants";
import { KnowledgeItemEditTag } from "../../knowledge-item-edit/components/knowledge-item-edit-tags";

interface KnowledgeItemCreateFormProps {
  workspaceSlug: string;
  knowledgeBaseId: string;
  /** The agent the form was opened from; the new item is linked to it. */
  agentId?: string;
}

export const KnowledgeItemCreateForm: FC<KnowledgeItemCreateFormProps> = ({
  knowledgeBaseId,
  agentId,
}) => {
  const { t } = useTranslation();
  const { handleSuccess } = useRouteModal();
  const [selectedType, setSelectedType] = useQueryState(
    "t",
    parseAsStringLiteral(KnowledgeItemTypeEnum).withDefault("FILE"),
  );
  const [isLoading, setIsLoading] = useState(false);
  // Upload state per picked file, by its id.
  const [uploads, setUploads] = useState<Record<string, FileUpload>>({});

  // Dynamic schema based on type
  const schema = useMemo(() => {
    switch (selectedType) {
      case "FILE":
        return createFileSchema();
      case "URL":
        return createUrlSchema();
      case "TEXT":
        return createTextSchema();
      default:
        return z.object({ type: z.enum(["FILE", "URL", "TEXT"]) });
    }
  }, [selectedType]);

  const form = useForm<KnowledgeItemCreateFormValues>({
    // The schema swaps with the selected type, so it can't be tied to the
    // form's static shape — this is the one place that gap is bridged.
    resolver: zodResolver(
      schema,
    ) as unknown as Resolver<KnowledgeItemCreateFormValues>,
    defaultValues: {
      title: "",
      content: "",
      tags: [],
    },
  });

  // A pasted shared file (Google Sheets, Docs, Slides) is checked as soon as
  // typing stops: what it holds, or why it can't be read before it is added.
  const url = useWatch({ control: form.control, name: "content" }) ?? "";
  const [checkedUrl] = useDebounceValue(url.trim(), KB_LINK_CHECK_DEBOUNCE_MS);
  const linkProvider =
    selectedType === "URL" ? providerFromUrl(url) : undefined;
  const linkCheck = useKnowledgeLinkCheck(
    knowledgeBaseId,
    linkProvider && providerFromUrl(checkedUrl) ? checkedUrl : "",
  );
  // Tạo waits for the check and stays off while the file can't be read.
  const linkBlocked =
    !!linkProvider &&
    (checkedUrl !== url.trim() ||
      linkCheck.isFetching ||
      linkCheck.isError ||
      !!linkCheck.data?.error);
  const linkTitle = linkProvider ? linkCheck.data?.title : undefined;
  // The title this form last filled in from a file. It follows the link
  // (a second file, or back to a web page) until the owner types their own.
  const autoTitle = useRef("");
  useEffect(() => {
    const title = form.getValues("title") ?? "";
    if (title !== "" && title !== autoTitle.current) return;
    if (linkTitle) {
      autoTitle.current = linkTitle;
      form.setValue("title", linkTitle, { shouldValidate: true });
    } else if (!linkProvider && autoTitle.current) {
      autoTitle.current = "";
      form.setValue("title", "");
    }
  }, [linkTitle, linkProvider, form]);

  const { mutateAsync } = useCreateKnowledgeItem(knowledgeBaseId);
  const { mutateAsync: processItem } = useProcessKnowledgeItem();
  const { mutateAsync: linkAgents } = useLinkKnowledgeItemToChatbots();

  // Link before processing: ingestion tags the item's content with the
  // agents linked at that moment. Returns how many agent links failed.
  const linkAndProcess = async (createdId: string) => {
    let linkFailed = 0;
    if (agentId) {
      ({ failed: linkFailed } = await linkAgents({
        knowledgeItemId: createdId,
        chatbotIds: [agentId],
      }));
    }
    await processItem({ knowledgeBaseId, id: createdId });
    return linkFailed;
  };

  // Each file becomes its own item named after it: an image a MEDIA item, a
  // document a FILE. A few upload at once, and one failing upload does not
  // stop the rest. Rows show each file's progress; a failed file can be
  // retried on its own.
  const uploadFiles = async (
    data: KnowledgeItemCreateFormValues,
    targets: FileType[],
  ) => {
    let linkFailed = 0;
    let processFailed = 0;
    const setUpload = (id: string, upload: FileUpload) =>
      setUploads((current) => ({ ...current, [id]: upload }));
    const { failed } = await runWithLimit(
      targets,
      KB_UPLOAD_CONCURRENCY,
      async ({ id, file }) => {
        let progress = 0;
        setUpload(id, { status: "uploading", progress });
        let created;
        try {
          created = await mutateAsync({
            type: KB_IMAGE_MIMES.includes(file.type) ? "MEDIA" : "FILE",
            title: fileTitle(file.name),
            tags: data.tags,
            sendable: !!data.sendable,
            file,
            onUploadProgress: (value) => {
              progress = value;
              setUpload(id, { status: "uploading", progress });
            },
          });
        } catch (error) {
          setUpload(id, { status: "failed", progress });
          throw error;
        }
        setUpload(id, { status: "done", progress: 100 });
        const createdId = created.data?.data?.id;
        if (!createdId) return;
        // The item exists now: a processing hiccup is not a failed upload, or
        // trying again would create it twice.
        try {
          linkFailed += await linkAndProcess(createdId);
        } catch (processError) {
          console.error("Error auto-processing knowledge item:", processError);
          processFailed += 1;
        }
      },
    );

    if (linkFailed) {
      toast.info(
        t("knowledge_item.link_after_create_error", { count: linkFailed }),
      );
    }
    if (processFailed)
      toast.info(t("knowledge_item.process_after_create_error"));
    return failed;
  };

  // Uploads the files not uploaded yet; closes once every file is in.
  const createFiles = async (
    data: KnowledgeItemCreateFormValues,
    only?: FileType,
  ) => {
    const files = data.files ?? [];
    const targets = only
      ? [only]
      : files.filter(({ id }) => uploads[id]?.status !== "done");
    const failed = await uploadFiles(data, targets);
    if (failed === 0 && !only) {
      toast.success(
        t("knowledge_item.media.create_success", { count: files.length }),
      );
      handleSuccess();
    } else if (failed === targets.length && !only) {
      toast.error(t("knowledge_item.create_error"));
    }
  };

  const retryFile = async (file: FileType) => {
    setIsLoading(true);
    try {
      await createFiles(form.getValues(), file);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = form.handleSubmit(async (data) => {
    if (selectedType === "FILE") {
      setIsLoading(true);
      try {
        await createFiles(data);
      } finally {
        setIsLoading(false);
      }
      return;
    }
    try {
      setIsLoading(true);
      const created = await mutateAsync({ ...data, type: selectedType });

      // Item exists now — report success and leave the form regardless of
      // what happens next, so a processing hiccup can't look like a failed
      // create and cause the user to resubmit (creating a duplicate item).
      toast.success(t("knowledge_item.create_success"));
      handleSuccess();

      // Every item starts as DRAFT, which the agent never uses. Kick off
      // ingestion right away, for every type, instead of making the user find
      // the "Process" action in the list.
      const createdId = created.data?.data?.id;
      // Link before processing: ingestion tags the item's content with the
      // agents linked at that moment.
      if (createdId && agentId) {
        const { failed } = await linkAgents({
          knowledgeItemId: createdId,
          chatbotIds: [agentId],
        });
        if (failed) {
          toast.info(
            t("knowledge_item.link_after_create_error", { count: failed }),
          );
        }
      }
      if (createdId) {
        try {
          await processItem({ knowledgeBaseId, id: createdId });
        } catch (processError) {
          console.error("Error auto-processing knowledge item:", processError);
          toast.info(t("knowledge_item.process_after_create_error"));
        }
      }
    } catch (error) {
      console.error("Error creating knowledge item:", error);
      // Show the API's reason (an empty file, a file that is not really a
      // PDF, ...) over the generic message.
      toast.error(
        readApiError(error).message ?? t("knowledge_item.create_error"),
      );
    } finally {
      setIsLoading(false);
    }
  });

  return (
    <RouteFocusModal.Form form={form}>
      <KeyboundForm
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col max-h-screen"
      >
        <RouteFocusModal.Header>
          <div className="flex items-center justify-end gap-x-2">
            <Button
              type="button"
              onClick={() => window.history.back()}
              variant="secondary"
            >
              {t("knowledge_item.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={!selectedType || isLoading || linkBlocked}
              isLoading={isLoading}
            >
              {t("knowledge_item.create_button")}
            </Button>
          </div>
        </RouteFocusModal.Header>

        <RouteFocusModal.Body className="flex flex-col items-center p-16 overflow-auto">
          <div className="flex w-full items-center max-w-[720px] flex-col gap-y-8 justify-center">
            <div className="space-y-6 w-full">
              {/* Type Selector */}
              <Form.Field
                name="type"
                control={form.control}
                render={({ field }) => (
                  <Form.Item>
                    <Form.Label>
                      {t("knowledge_item.select_type_label")}
                    </Form.Label>
                    <Form.Control>
                      <KnowledgeItemTypeSelector
                        value={selectedType}
                        onChange={(type) => {
                          setSelectedType(type);
                          field.onChange(type);
                        }}
                      />
                    </Form.Control>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />

              {/* Conditional Form Based on Type */}
              {selectedType && (
                <div className="border-t pt-6 space-y-4">
                  {/* Title */}
                  {selectedType !== "FILE" && (
                    <Form.Field
                      control={form.control}
                      name="title"
                      render={({ field, fieldState }) => (
                        <Form.Item>
                          <Form.Label>{t("knowledge_item.title")}</Form.Label>
                          <Form.Control>
                            <Input
                              {...field}
                              placeholder={t(
                                "knowledge_item.title_placeholder",
                              )}
                              aria-invalid={!!fieldState.error}
                              aria-errormessage={fieldState.error?.message}
                            />
                          </Form.Control>
                          <Form.ErrorMessage />
                        </Form.Item>
                      )}
                    />
                  )}
                  {/* One field: the label sits on the input, chosen tags below. */}
                  <Form.Field
                    control={form.control}
                    name="tags"
                    render={({ field }) => {
                      const tags = field.value || [];
                      return (
                        <Form.Item>
                          <Form.Label>{t("knowledge_item.addTag")}</Form.Label>
                          <KnowledgeItemEditTag
                            defaultValues={tags}
                            knowledgeBaseId={knowledgeBaseId}
                            onAdd={(tag) => {
                              if (!tags.includes(tag)) {
                                field.onChange([...tags, tag]);
                              }
                            }}
                          />
                          {tags.length > 0 && (
                            <ChipGroup
                              onRemove={(index) => {
                                field.onChange(
                                  tags.filter((_, i) => i !== index),
                                );
                              }}
                              onClearAll={() => {
                                field.onChange([]);
                              }}
                            >
                              {tags.map((tag, index) => (
                                <ChipGroup.Chip key={`${tag}`} index={index}>
                                  {tag}
                                </ChipGroup.Chip>
                              ))}
                            </ChipGroup>
                          )}
                        </Form.Item>
                      );
                    }}
                  />
                  {selectedType === "FILE" && (
                    <FileForm
                      form={form}
                      isLoading={isLoading}
                      uploads={uploads}
                      onRetry={retryFile}
                    />
                  )}
                  {selectedType === "URL" && (
                    <UrlForm
                      form={form}
                      linkResult={
                        linkProvider && (
                          <LinkCheckResult
                            provider={linkProvider}
                            check={linkCheck}
                          />
                        )
                      }
                    />
                  )}
                  {selectedType === "TEXT" && <TextForm form={form} />}
                </div>
              )}
            </div>
          </div>
        </RouteFocusModal.Body>
      </KeyboundForm>
    </RouteFocusModal.Form>
  );
};
