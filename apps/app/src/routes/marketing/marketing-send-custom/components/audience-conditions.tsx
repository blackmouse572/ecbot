import { Plus } from "@medusajs/icons";
import { Button, Select, Text } from "@medusajs/ui";
import type { FC } from "react";
import {
  useFieldArray,
  useFormState,
  useWatch,
  type UseFormReturn,
} from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  AUDIENCE_CARD_FIELDS,
  AUDIENCE_MATCHES,
  AUDIENCE_MAX_ROWS,
} from "../../constants";
import type { MarketingCustomSendFormData } from "../../schemas";
import type { AudienceMatch } from "../../types";
import { withoutCardRows } from "../utils";
import { AudienceConditionRow } from "./audience-condition-row";

type AudienceConditionsProps = {
  form: UseFormReturn<MarketingCustomSendFormData>;
};

/**
 * "Khách khớp Tất cả / Bất kỳ điều kiện" and its rows. The Kênh row the
 * channel ticks keep is not shown here.
 */
export const AudienceConditions: FC<AudienceConditionsProps> = ({ form }) => {
  const { t } = useTranslation();

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "conditions",
  });

  const match = useWatch({ control: form.control, name: "match" });

  const { errors } = useFormState({
    control: form.control,
    name: "conditions",
  });

  // Ticked pages only narrow when every row must match.
  const setMatch = (value: string) => {
    // SAFETY: the match select lists AUDIENCE_MATCHES only.
    const next = value as AudienceMatch;

    form.setValue("match", next, { shouldDirty: true });

    if (next === "ANY") {
      form.setValue(
        "conditions",
        withoutCardRows(form.getValues("conditions")),
        { shouldDirty: true },
      );
    }
  };

  return (
    <div className="flex flex-col gap-y-3">
      <div className="flex items-center gap-x-2">
        <Text size="small" weight="plus">
          {t("marketing.custom.audience.matchBefore")}
        </Text>
        <Select value={match} onValueChange={setMatch}>
          <Select.Trigger
            className="w-28"
            aria-label={t("marketing.custom.audience.matchBefore")}
          >
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            {AUDIENCE_MATCHES.map((value) => (
              <Select.Item key={value} value={value}>
                {t(`marketing.custom.audience.match.${value}`)}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
        <Text size="small" weight="plus">
          {t("marketing.custom.audience.matchAfter")}
        </Text>
      </div>
      {fields.map((row, index) =>
        AUDIENCE_CARD_FIELDS.includes(row.field) ? null : (
          <AudienceConditionRow
            key={row.id}
            form={form}
            index={index}
            onRemove={() => remove(index)}
          />
        ),
      )}
      {errors.conditions?.root?.message || errors.conditions?.message ? (
        <Text size="small" className="text-ui-fg-error">
          {errors.conditions?.root?.message ?? errors.conditions?.message}
        </Text>
      ) : null}
      <div>
        <Button
          type="button"
          size="small"
          variant="transparent"
          disabled={
            fields.filter((row) => !AUDIENCE_CARD_FIELDS.includes(row.field))
              .length >= AUDIENCE_MAX_ROWS
          }
          onClick={() => append({ field: "STAGE", operator: "IN", values: [] })}
        >
          <Plus />
          {t("marketing.custom.audience.add")}
        </Button>
      </div>
    </div>
  );
};
