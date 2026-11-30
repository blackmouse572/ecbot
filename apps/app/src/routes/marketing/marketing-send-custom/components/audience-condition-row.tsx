import { useCustomerTagList } from "@/hooks/api/customer-tags";
import { useProductGroups } from "@/hooks/api/product-groups";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { TrianglesMini, XMark } from "@medusajs/icons";
import {
  Badge,
  DropdownMenu,
  IconButton,
  Input,
  Select,
  Text,
} from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import type { FC, Ref } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useStageLabel } from "../../components/stage-label";
import { StageTag } from "../../components/stage-tag";
import {
  AUDIENCE_FIELDS,
  AUDIENCE_LIST_OPERATORS,
  AUDIENCE_NUMBER_OPERATORS,
  AUDIENCE_OPERATORS,
  JOURNEY_STAGES,
} from "../../constants";
import type { MarketingCustomSendFormData } from "../../schemas";
import type { AudienceField, StageKey } from "../../types";

/** Product groups a shop picks from: enough for any shop we serve today. */
const GROUPS_PAGE_SIZE = 100;

type AudienceConditionRowProps = {
  form: UseFormReturn<MarketingCustomSendFormData>;
  index: number;
  onRemove: () => void;
};

/** One "Khách khớp" row: what to look at, how, and the value. */
export const AudienceConditionRow: FC<AudienceConditionRowProps> = ({
  form,
  index,
  onRemove,
}) => {
  const { t } = useTranslation();
  const name = `conditions.${index}` as const;

  const [field, operator] = useWatch({
    control: form.control,
    name: [`${name}.field`, `${name}.operator`],
  });

  // A new field starts on its first operator, with nothing picked.
  const setField = (value: string) => {
    // SAFETY: the field select lists AUDIENCE_FIELDS only.
    const next = value as AudienceField;

    form.setValue(
      name,
      { field: next, operator: AUDIENCE_OPERATORS[next][0], values: [] },
      { shouldDirty: true },
    );
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-2 sm:grid-cols-[160px_140px_minmax(0,1fr)_auto]">
      <Select value={field} onValueChange={setField}>
        <Select.Trigger aria-label={t("marketing.custom.audience.fieldLabel")}>
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          {AUDIENCE_FIELDS.map((value) => (
            <Select.Item key={value} value={value}>
              {t(`marketing.custom.audience.field.${value}`)}
            </Select.Item>
          ))}
        </Select.Content>
      </Select>
      <Form.Field
        control={form.control}
        name={`${name}.operator`}
        render={({ field: { onChange, ref, ...rest } }) => (
          <Select
            {...rest}
            // Radix sends "" while the list swaps to a new field's operators.
            onValueChange={(value) => value && onChange(value)}
          >
            <Select.Trigger
              ref={ref}
              aria-label={t("marketing.custom.audience.operatorLabel")}
            >
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              {AUDIENCE_OPERATORS[field].map((value) => (
                <Select.Item key={value} value={value}>
                  {t(`marketing.custom.audience.operator.${value}`)}
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
        )}
      />
      {/* On a phone the value takes the row under field and operator. */}
      <div className="col-span-2 min-w-0 sm:col-span-1">
        {AUDIENCE_LIST_OPERATORS.includes(operator) ? (
          <Form.Field
            control={form.control}
            name={`${name}.values`}
            render={({ field: { ref, value, onChange }, fieldState }) => (
              <Form.Item>
                <Form.Control>
                  <ConditionValues
                    ref={ref}
                    invalid={!!fieldState.error}
                    field={field}
                    value={value}
                    onChange={onChange}
                  />
                </Form.Control>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
        ) : AUDIENCE_NUMBER_OPERATORS.includes(operator) ? (
          <Form.Field
            control={form.control}
            name={`${name}.number`}
            render={({ field: { value, onChange, ...rest } }) => (
              <Form.Item>
                <div className="flex items-center gap-x-2">
                  <Form.Control>
                    <Input
                      {...rest}
                      type="number"
                      min={0}
                      inputMode="numeric"
                      className="w-28"
                      value={value ?? ""}
                      onChange={(e) =>
                        onChange(
                          e.target.value === ""
                            ? undefined
                            : Math.trunc(Number(e.target.value)),
                        )
                      }
                    />
                  </Form.Control>
                  <Text size="small" className="text-ui-fg-subtle">
                    {t(
                      `marketing.custom.audience.unit.${field === "LAST_MESSAGE" ? operator : field}`,
                    )}
                  </Text>
                </div>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
        ) : (
          <Text size="small" className="text-ui-fg-subtle py-1.5">
            {t("marketing.custom.audience.unit.afterPrice")}
          </Text>
        )}
      </div>
      <IconButton
        type="button"
        variant="transparent"
        size="small"
        aria-label={t("marketing.custom.audience.remove")}
        className="col-start-3 row-start-1 sm:col-start-4"
        onClick={onRemove}
      >
        <XMark />
      </IconButton>
    </div>
  );
};

type ConditionValuesProps = {
  ref?: Ref<HTMLButtonElement>;
  invalid?: boolean;
  field: AudienceField;
  value: string[];
  onChange: (value: string[]) => void;
};

/**
 * Picks stages, product groups or labels, by what the row looks at. The
 * picked ones show as tags in the field, stages in their colour.
 */
const ConditionValues: FC<ConditionValuesProps> = ({
  ref,
  invalid,
  field,
  value,
  onChange,
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const stageLabel = useStageLabel();

  const isGroup =
    field === "PRODUCT_GROUP_ASKED" || field === "PRODUCT_GROUP_BOUGHT";

  const { groups } = useProductGroups(isGroup ? workspaceSlug : "", {
    perPage: GROUPS_PAGE_SIZE,
  });

  const { tags } = useCustomerTagList({ enabled: field === "LABEL" });

  const options =
    field === "STAGE"
      ? JOURNEY_STAGES.map((stage) => ({
          value: stage,
          label: stageLabel(stage),
        }))
      : field === "LABEL"
        ? tags.map((tag) => ({
            value: tag.id,
            label: tag.emoji ? `${tag.emoji} ${tag.name}` : tag.name,
          }))
        : groups.map((group) => ({ value: group.id, label: group.name }));

  const picked = options.filter((option) => value.includes(option.value));

  const toggle = (id: string, on: boolean) =>
    onChange(on ? [...value, id] : value.filter((v) => v !== id));

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger asChild>
        <button
          ref={ref}
          type="button"
          aria-invalid={invalid}
          className="bg-ui-bg-field shadow-buttons-neutral hover:bg-ui-bg-field-hover focus-visible:shadow-borders-interactive-with-active aria-[invalid=true]:!shadow-borders-error txt-compact-small flex min-h-8 w-full items-center justify-between gap-x-2 rounded-md px-2 py-1 outline-none transition-fg"
        >
          {picked.length ? (
            <span className="flex min-w-0 flex-wrap gap-1">
              {picked.map((option) =>
                field === "STAGE" ? (
                  // SAFETY: STAGE options are JOURNEY_STAGES.
                  <StageTag
                    key={option.value}
                    stage={option.value as StageKey}
                  />
                ) : (
                  <Badge key={option.value} size="2xsmall" rounded="full">
                    {option.label}
                  </Badge>
                ),
              )}
            </span>
          ) : (
            <span className="text-ui-fg-muted">
              {t("marketing.custom.audience.pick")}
            </span>
          )}
          <TrianglesMini className="text-ui-fg-muted shrink-0" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="start" className="max-h-72 overflow-y-auto">
        {options.map((option) => (
          <DropdownMenu.CheckboxItem
            key={option.value}
            checked={value.includes(option.value)}
            onCheckedChange={(on) => toggle(option.value, on)}
            // Several can be picked without reopening the menu.
            onSelect={(e) => e.preventDefault()}
          >
            {option.label}
          </DropdownMenu.CheckboxItem>
        ))}
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};
