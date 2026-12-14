import { NoteTextarea } from "@/components/common/note-textarea";
import {
  useCreateCustomerFact,
  useUpdateCustomerFact,
  type CustomerFactGetResponseDto,
} from "@/hooks/api/customer-facts";
import { readApiError } from "@/libs/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Drawer, Select, Text, toast } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import { useEffect, type FC } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { FACT_KINDS, FACT_TEXT_MAX } from "./constants";
import { factFormSchema, type FactFormData } from "./schemas";

type Props = {
  customerId: string;
  // The fact to edit; none adds a new one.
  fact?: CustomerFactGetResponseDto;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const KEY = "conversations.customer.panel.facts";

const toFormValues = (fact?: CustomerFactGetResponseDto): FactFormData => ({
  kind: fact?.kind ?? "PREFERENCE",
  text: fact?.text ?? "",
});

/** Add or edit one remembered fact. A staff edit locks it from the bot. */
export const FactDrawer: FC<Props> = ({
  customerId,
  fact,
  open,
  onOpenChange,
}) => {
  const { t } = useTranslation();
  const create = useCreateCustomerFact(customerId);
  const update = useUpdateCustomerFact(customerId);
  const isPending = create.isPending || update.isPending;

  const form = useForm<FactFormData>({
    resolver: zodResolver(factFormSchema),
    defaultValues: toFormValues(fact),
  });
  const text = useWatch({ control: form.control, name: "text" }) ?? "";

  useEffect(() => {
    if (open) form.reset(toFormValues(fact));
  }, [open, fact, form]);

  // The panel shows the change at once, so the drawer closes right away; a
  // failed save puts the old fact back and says why.
  const handleSubmit = form.handleSubmit((data) => {
    const body = { kind: data.kind, text: data.text.trim() };
    const callbacks = {
      onSuccess: () =>
        toast.success(t(fact ? `${KEY}.toast.updated` : `${KEY}.toast.added`)),
      onError: (error: unknown) =>
        toast.error(readApiError(error).message ?? t(`${KEY}.toast.failed`)),
    };
    if (fact) update.mutate({ factId: fact.id, ...body }, callbacks);
    else create.mutate(body, callbacks);
    onOpenChange(false);
  });

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Form {...form}>
          <form onSubmit={handleSubmit} className="flex h-full flex-col">
            <Drawer.Header>
              <Drawer.Title>
                {t(fact ? `${KEY}.edit.title` : `${KEY}.add.title`)}
              </Drawer.Title>
              <Drawer.Description className="sr-only">
                {t(`${KEY}.add.description`)}
              </Drawer.Description>
            </Drawer.Header>
            <Drawer.Body className="flex flex-1 flex-col gap-y-4 overflow-y-auto">
              <Form.Field
                control={form.control}
                name="kind"
                render={({ field: { onChange, ref, ...field } }) => (
                  <Form.Item>
                    <Form.Label>{t(`${KEY}.fields.kind`)}</Form.Label>
                    <Form.Control>
                      <Select {...field} onValueChange={onChange}>
                        <Select.Trigger ref={ref}>
                          <Select.Value />
                        </Select.Trigger>
                        <Select.Content>
                          {FACT_KINDS.map((kind) => (
                            <Select.Item key={kind} value={kind}>
                              {t(`${KEY}.kind.${kind}`)}
                            </Select.Item>
                          ))}
                        </Select.Content>
                      </Select>
                    </Form.Control>
                  </Form.Item>
                )}
              />
              <Form.Field
                control={form.control}
                name="text"
                render={({ field }) => (
                  <Form.Item>
                    <Form.Label>{t(`${KEY}.fields.text`)}</Form.Label>
                    <Form.Control>
                      <NoteTextarea
                        {...field}
                        rows={3}
                        maxLength={FACT_TEXT_MAX}
                        placeholder={t(`${KEY}.fields.textPlaceholder`)}
                      />
                    </Form.Control>
                    <div className="flex justify-end">
                      <Text
                        size="xsmall"
                        className="text-ui-fg-muted shrink-0 tabular-nums"
                      >
                        {text.length}/{FACT_TEXT_MAX}
                      </Text>
                    </div>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />
            </Drawer.Body>
            <Drawer.Footer>
              <Drawer.Close asChild>
                <Button type="button" variant="secondary" size="small">
                  {t("actions.cancel")}
                </Button>
              </Drawer.Close>
              <Button type="submit" size="small" isLoading={isPending}>
                {t("actions.save")}
              </Button>
            </Drawer.Footer>
          </form>
        </Form>
      </Drawer.Content>
    </Drawer>
  );
};
