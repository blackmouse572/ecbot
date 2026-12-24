import { NoteTextarea } from "@/components/common/note-textarea";
import {
  useCreateCustomerTag,
  useUpdateCustomerTag,
  type CustomerTagCreateRequestDto,
} from "@/hooks/api/customer-tags";
import { readApiError } from "@/libs/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Drawer, Input, RadioGroup, toast } from "@medusajs/ui";
import { EmojiPickerButton, Form } from "@repo/ui/common-components";
import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { TAG_AGENT_ACTION_FLAGS, TAG_AGENT_ACTIONS } from "../constants";
import { TagFormSchema, type TagFormValues } from "../schemas";
import { tagAgentActionOf } from "../tag-agent-action";
import type { CustomerTagDrawerTarget } from "../types";

type Props = {
  target: CustomerTagDrawerTarget;
  onClose: () => void;
};

export const CustomerTagDrawer: FC<Props> = ({ target, onClose }) => {
  const { t } = useTranslation();
  const isOpen = target !== null;
  const isNew = target === "new";
  const tag = !isNew && target ? target : null;
  const createMutation = useCreateCustomerTag();
  const updateMutation = useUpdateCustomerTag(tag?.id ?? null);

  const form = useForm<TagFormValues>({
    resolver: zodResolver(TagFormSchema),
    defaultValues: {
      name: "",
      emoji: "",
      description: "",
      agentAction: "tag",
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    if (tag) {
      form.reset({
        name: tag.name,
        emoji: tag.emoji ?? "",
        description: tag.description ?? "",
        agentAction: tagAgentActionOf(tag),
      });
    } else {
      form.reset({
        name: "",
        emoji: "",
        description: "",
        agentAction: "tag",
      });
    }
  }, [isOpen, tag, form]);

  const isPending = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = form.handleSubmit(async (values) => {
    const payload: CustomerTagCreateRequestDto = {
      name: values.name.trim(),
      emoji: values.emoji?.trim() || null,
      description: values.description?.trim() || null,
      ...TAG_AGENT_ACTION_FLAGS[values.agentAction],
    };
    try {
      if (tag) {
        await updateMutation.mutateAsync(payload);
        toast.success(t("settings.customerTags.toast.updated"));
      } else {
        await createMutation.mutateAsync(payload);
        toast.success(t("settings.customerTags.toast.created"));
      }
      onClose();
    } catch (e) {
      console.error(e);
      // 409 = tag name already taken in this workspace.
      if (readApiError(e).status === 409) {
        form.setError("name", {
          type: "manual",
          message: t("settings.customerTags.errors.nameTaken"),
        });
        return;
      }
      toast.error(
        t(
          tag
            ? "settings.customerTags.toast.updateFailed"
            : "settings.customerTags.toast.createFailed",
        ),
      );
    }
  });

  return (
    <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Drawer.Content>
        <Drawer.Header>
          <Drawer.Title>
            {tag
              ? t("settings.customerTags.actions.edit")
              : t("settings.customerTags.actions.create")}
          </Drawer.Title>
        </Drawer.Header>
        <Drawer.Body className="overflow-y-auto">
          <Form {...form}>
            <form
              id="customer-tag-form"
              onSubmit={handleSubmit}
              className="flex flex-col gap-y-4"
            >
              <Form.Field
                control={form.control}
                name="name"
                render={({ field }) => (
                  <Form.Item>
                    <Form.Label>
                      {t("settings.customerTags.fields.name")}
                    </Form.Label>
                    <div className="flex items-center gap-x-2 [&_div]:flex-1">
                      <Form.Field
                        control={form.control}
                        name="emoji"
                        render={({ field: emojiField }) => (
                          <EmojiPickerButton
                            aria-label={t("settings.customerTags.fields.emoji")}
                            value={emojiField.value}
                            onChange={emojiField.onChange}
                          />
                        )}
                      />
                      <Form.Control className="size-full">
                        <Input
                          {...field}
                          placeholder={t(
                            "settings.customerTags.fields.namePlaceholder",
                          )}
                        />
                      </Form.Control>
                    </div>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />
              <Form.Field
                control={form.control}
                name="description"
                render={({ field }) => (
                  <Form.Item>
                    <Form.Label>
                      {t("settings.customerTags.fields.description")}
                    </Form.Label>
                    <Form.Control>
                      <NoteTextarea
                        {...field}
                        value={field.value ?? ""}
                        rows={3}
                        placeholder={t(
                          "settings.customerTags.fields.descriptionPlaceholder",
                        )}
                      />
                    </Form.Control>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />
              <Form.Field
                control={form.control}
                name="agentAction"
                render={({ field: { onChange, ...field } }) => (
                  <Form.Item>
                    <Form.Label>
                      {t("settings.customerTags.agentAction.formLabel")}
                    </Form.Label>
                    <Form.Control>
                      <RadioGroup
                        {...field}
                        onValueChange={onChange}
                        className="flex flex-col gap-y-2"
                      >
                        {TAG_AGENT_ACTIONS.map((action) => (
                          <RadioGroup.ChoiceBox
                            key={action}
                            value={action}
                            label={t(
                              `settings.customerTags.agentAction.${action}.label`,
                            )}
                            description={t(
                              `settings.customerTags.agentAction.${action}.hint`,
                            )}
                          />
                        ))}
                      </RadioGroup>
                    </Form.Control>
                  </Form.Item>
                )}
              />
            </form>
          </Form>
        </Drawer.Body>
        <Drawer.Footer>
          <div className="flex items-center justify-end gap-x-2">
            <Drawer.Close asChild>
              <Button type="button" variant="secondary" size="small">
                {t("actions.cancel")}
              </Button>
            </Drawer.Close>
            <Button
              type="submit"
              form="customer-tag-form"
              variant="primary"
              size="small"
              isLoading={isPending}
              disabled={isPending}
            >
              {tag ? t("actions.save") : t("actions.create")}
            </Button>
          </div>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  );
};
