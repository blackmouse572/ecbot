import type { CustomerTagGetResponseDto } from "@/hooks/api/customer-tags";
import { Input, Select, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import type { StepFormData } from "../steps";

type FlowStepFieldsProps = {
  step: StepFormData;
  /** The text of Tin 1, Tin 2 and on. */
  messages: string[];
  tags: CustomerTagGetResponseDto[];
  onChange: (patch: Partial<StepFormData>) => void;
};

/** A step's name and what the shop fills in for it, on one line. */
export const FlowStepFields: FC<FlowStepFieldsProps> = ({
  step,
  messages,
  tags,
  onChange,
}) => {
  const { t } = useTranslation();
  const label = t(`marketing.custom.flow.type.${step.type}`);

  if (step.type === "WAIT") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Text size="small" weight="plus" className="whitespace-nowrap">
          {label}
        </Text>
        <Input
          type="number"
          size="small"
          min={1}
          inputMode="numeric"
          className="w-20"
          aria-label={label}
          value={step.hours ?? ""}
          onChange={(e) =>
            onChange({
              hours:
                e.target.value === ""
                  ? undefined
                  : Math.trunc(Number(e.target.value)),
            })
          }
        />
        <Text size="small" className="text-ui-fg-subtle">
          {t("marketing.custom.flow.hours")}
        </Text>
      </div>
    );
  }

  if (step.type === "SEND") {
    const text = (messages[step.message ?? 0] ?? "")
      .replaceAll("{name}", t("marketing.send.message.tokenName"))
      .replaceAll("{product}", t("marketing.send.message.tokenProduct"));

    return (
      <div className="flex min-w-0 flex-col gap-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Text size="small" weight="plus" className="whitespace-nowrap">
            {label}
          </Text>
          <Select
            size="small"
            value={String(step.message ?? 0)}
            onValueChange={(value) => onChange({ message: Number(value) })}
          >
            <Select.Trigger
              className="w-auto min-w-24 whitespace-nowrap"
              aria-label={label}
            >
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              {messages.map((_, index) => (
                <Select.Item key={index} value={String(index)}>
                  {t("marketing.custom.message.tab", { n: index + 1 })}
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
        </div>
        {text.trim() && (
          <Text size="small" className="text-ui-fg-subtle line-clamp-1">
            {text}
          </Text>
        )}
      </div>
    );
  }

  if (step.type === "TAG") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Text size="small" weight="plus" className="whitespace-nowrap">
          {label}
        </Text>
        <Select
          size="small"
          value={step.tagId ?? ""}
          onValueChange={(tagId) => onChange({ tagId })}
        >
          <Select.Trigger className="w-44 max-w-full" aria-label={label}>
            <Select.Value placeholder={t("marketing.custom.flow.pickTag")} />
          </Select.Trigger>
          <Select.Content>
            {tags.map((tag) => (
              <Select.Item key={tag.id} value={tag.id}>
                {tag.emoji ? `${tag.emoji} ${tag.name}` : tag.name}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      </div>
    );
  }

  return (
    <Text size="small" weight="plus">
      {label}
    </Text>
  );
};
