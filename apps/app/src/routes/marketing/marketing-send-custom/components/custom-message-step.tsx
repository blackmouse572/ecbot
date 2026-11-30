import type { MarketingSendDraftRequestDto } from "@/hooks/api/marketing-sends";
import { Plus, XMark } from "@medusajs/icons";
import { Button, clx, Heading, IconButton, Input } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import type { FC } from "react";
import { useFormState, useWatch, type UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { SendMessageEditor } from "../../marketing-send-create/components/send-message-editor";
import { SendRewriteActions } from "../../marketing-send-create/components/send-rewrite-actions";
import { MARKETING_FOLLOW_UPS_MAX } from "../../constants";
import type { MarketingCustomSendFormData } from "../../schemas";
import { withMessageAdded, withMessageRemoved } from "../steps";
import { MessageButtons } from "./message-buttons";
import { MessagePreview } from "./message-preview";

type Rewrite = NonNullable<MarketingSendDraftRequestDto["rewrite"]>;

type CustomMessageStepProps = {
  form: UseFormReturn<MarketingCustomSendFormData>;
  /** The Tin open now, 0 for Tin 1. */
  active: number;
  onActiveChange: (index: number) => void;
  drafting: boolean;
  onWrite: (rewrite?: Rewrite) => void;
};

/**
 * Bước 2, Tin nhắn: Tin 1 and the ones the steps send later, each with
 * its text, buttons and a preview. Ecbot drafts Tin 1 from the offer.
 */
export const CustomMessageStep: FC<CustomMessageStepProps> = ({
  form,
  active,
  onActiveChange,
  drafting,
  onWrite,
}) => {
  const { t } = useTranslation();

  const [messages, tone] = useWatch({
    control: form.control,
    name: ["messages", "tone"],
  });

  const message = messages[active] ?? messages[0];

  // Only the open Tin shows its error, so the tabs mark the others.
  const { errors } = useFormState({ control: form.control, name: "messages" });

  // A new Tin goes a day later to whoever has not replied.
  const add = () => {
    const index = messages.length;

    form.setValue("messages", [...messages, { text: "", buttons: [] }], {
      shouldDirty: true,
    });
    form.setValue("steps", withMessageAdded(form.getValues("steps"), index), {
      shouldDirty: true,
    });
    onActiveChange(index);
  };

  const removeActive = () => {
    form.setValue(
      "messages",
      messages.filter((_, i) => i !== active),
      { shouldDirty: true },
    );
    form.setValue(
      "steps",
      withMessageRemoved(form.getValues("steps"), active),
      { shouldDirty: true },
    );
    onActiveChange(active - 1);
  };

  return (
    <div className="grid w-full max-w-[1040px] grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-y-6">
        <Heading>{t("marketing.custom.steps.message")}</Heading>
        <div className="flex flex-wrap items-center gap-2" role="tablist">
          {messages.map((_, index) => (
            <button
              key={index}
              type="button"
              role="tab"
              aria-selected={index === active}
              aria-invalid={!!errors.messages?.[index]}
              onClick={() => onActiveChange(index)}
              className={clx(
                "txt-compact-small-plus rounded-full px-3 py-1.5 outline-none transition-fg focus-visible:shadow-borders-focus",
                index === active
                  ? "bg-ui-bg-base shadow-borders-base text-ui-fg-base"
                  : "text-ui-fg-subtle hover:bg-ui-bg-base-hover",
                "aria-[invalid=true]:text-ui-fg-error",
              )}
            >
              {t("marketing.custom.message.tab", { n: index + 1 })}
            </button>
          ))}
          {messages.length <= MARKETING_FOLLOW_UPS_MAX && (
            <Button
              type="button"
              size="small"
              variant="transparent"
              className="ml-auto"
              onClick={add}
            >
              <Plus />
              {t("marketing.custom.message.add")}
            </Button>
          )}
        </div>
        {active === 0 && (
          <Form.Field
            control={form.control}
            name="offer"
            render={({ field }) => (
              <Form.Item>
                <Form.Label optional>
                  {t("marketing.send.message.offer")}
                </Form.Label>
                <Form.Control>
                  <Input
                    {...field}
                    placeholder={t("marketing.send.message.offerPlaceholder")}
                  />
                </Form.Control>
                <Form.Hint>{t("marketing.send.message.offerHint")}</Form.Hint>
              </Form.Item>
            )}
          />
        )}
        <Form.Field
          // Each Tin has its own editor, so its chips start from its text.
          key={active}
          control={form.control}
          name={`messages.${active}.text`}
          render={({ field, fieldState }) => (
            <Form.Item>
              <div className="flex items-center justify-between">
                <Form.Label>{t("marketing.send.message.text")}</Form.Label>
                {active > 0 && (
                  <IconButton
                    type="button"
                    size="small"
                    variant="transparent"
                    aria-label={t("marketing.custom.message.remove", {
                      n: active + 1,
                    })}
                    onClick={removeActive}
                  >
                    <XMark />
                  </IconButton>
                )}
              </div>
              <SendMessageEditor
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                disabled={drafting}
                invalid={!!fieldState.error}
                placeholder={t(
                  drafting
                    ? "marketing.send.message.drafting"
                    : "marketing.send.message.placeholder",
                )}
                actions={
                  <SendRewriteActions
                    tone={tone}
                    disabled={drafting || !message.text.trim()}
                    onRewrite={(rewrite, value) => {
                      if (value) form.setValue("tone", value);
                      onWrite(rewrite);
                    }}
                  />
                }
              />
              <Form.ErrorMessage />
            </Form.Item>
          )}
        />
        <MessageButtons
          key={`buttons-${active}`}
          form={form}
          message={active}
        />
      </div>
      <MessagePreview text={message.text} buttons={message.buttons} />
    </div>
  );
};
