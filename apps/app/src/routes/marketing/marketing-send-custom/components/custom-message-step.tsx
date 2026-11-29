import type { MarketingSendDraftRequestDto } from "@/hooks/api/marketing-sends";
import { Heading, Input } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import type { FC } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { SendMessageEditor } from "../../marketing-send-create/components/send-message-editor";
import { SendRewriteActions } from "../../marketing-send-create/components/send-rewrite-actions";
import type { MarketingCustomSendFormData } from "../../schemas";

type Rewrite = NonNullable<MarketingSendDraftRequestDto["rewrite"]>;

type CustomMessageStepProps = {
  form: UseFormReturn<MarketingCustomSendFormData>;
  drafting: boolean;
  onWrite: (rewrite?: Rewrite) => void;
};

/** Bước 2, Tin nhắn: the offer, and the text Ecbot drafts from it. */
export const CustomMessageStep: FC<CustomMessageStepProps> = ({
  form,
  drafting,
  onWrite,
}) => {
  const { t } = useTranslation();

  const [text, tone] = useWatch({
    control: form.control,
    name: ["text", "tone"],
  });

  return (
    <div className="flex w-full max-w-[720px] flex-col gap-y-8">
      <Heading>{t("marketing.custom.steps.message")}</Heading>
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
      <Form.Field
        control={form.control}
        name="text"
        render={({ field, fieldState }) => (
          <Form.Item>
            <Form.Label>{t("marketing.send.message.text")}</Form.Label>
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
                  disabled={drafting || !text.trim()}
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
    </div>
  );
};
