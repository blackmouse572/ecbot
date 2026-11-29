import { Plus, XMark } from "@medusajs/icons";
import { Button, IconButton, Input, Select, Text } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import type { FC } from "react";
import { useFieldArray, useWatch, type UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  MARKETING_BUTTON_LABEL_MAX,
  MARKETING_BUTTONS_MAX,
} from "../../constants";
import type {
  MarketingButtonFormData,
  MarketingCustomSendFormData,
} from "../../schemas";

type MessageButtonsProps = {
  form: UseFormReturn<MarketingCustomSendFormData>;
  /** 0 is Tin 1. */
  message: number;
};

const KINDS: MarketingButtonFormData["kind"][] = ["REPLY", "URL"];

/** "Nút trong tin": up to three, each sends a reply or opens a link. */
export const MessageButtons: FC<MessageButtonsProps> = ({ form, message }) => {
  const { t } = useTranslation();
  const name = `messages.${message}.buttons` as const;

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name,
  });

  const buttons = useWatch({ control: form.control, name });

  return (
    <div className="flex flex-col gap-y-2">
      <Text size="small" weight="plus">
        {t("marketing.custom.message.buttons")}
      </Text>
      {fields.map((row, index) => (
        <div
          key={row.id}
          className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-2 sm:grid-cols-[140px_140px_minmax(0,1fr)_auto]"
        >
          <Form.Field
            control={form.control}
            name={`${name}.${index}.label`}
            render={({ field }) => (
              <Form.Item>
                <Form.Control>
                  <Input
                    {...field}
                    maxLength={MARKETING_BUTTON_LABEL_MAX}
                    aria-label={t("marketing.custom.message.buttonLabel")}
                    placeholder={t("marketing.custom.message.buttonLabel")}
                  />
                </Form.Control>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
          <Form.Field
            control={form.control}
            name={`${name}.${index}.kind`}
            render={({ field: { onChange, ref, ...field } }) => (
              <Select {...field} onValueChange={onChange}>
                <Select.Trigger
                  ref={ref}
                  aria-label={t("marketing.custom.message.buttonKindLabel")}
                >
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  {KINDS.map((kind) => (
                    <Select.Item key={kind} value={kind}>
                      {t(`marketing.custom.message.buttonKind.${kind}`)}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            )}
          />
          <Form.Field
            control={form.control}
            name={`${name}.${index}.value`}
            render={({ field }) => (
              <Form.Item className="col-span-2 sm:col-span-1">
                <Form.Control>
                  <Input
                    {...field}
                    aria-label={t(
                      buttons?.[index]?.kind === "URL"
                        ? "marketing.custom.message.buttonLink"
                        : "marketing.custom.message.buttonReply",
                    )}
                    placeholder={
                      buttons?.[index]?.kind === "URL"
                        ? "https://"
                        : t("marketing.custom.message.buttonReply")
                    }
                  />
                </Form.Control>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
          <IconButton
            type="button"
            variant="transparent"
            size="small"
            className="col-start-3 row-start-1 sm:col-start-4"
            aria-label={t("marketing.custom.message.removeButton")}
            onClick={() => remove(index)}
          >
            <XMark />
          </IconButton>
        </div>
      ))}
      {fields.length < MARKETING_BUTTONS_MAX && (
        <div>
          <Button
            type="button"
            size="small"
            variant="transparent"
            onClick={() => append({ label: "", kind: "REPLY", value: "" })}
          >
            <Plus />
            {t("marketing.custom.message.addButton")}
          </Button>
        </div>
      )}
    </div>
  );
};
