import { useMarketingAudiencePreview } from "@/hooks/api/marketing-sends";
import { useMarketingSettings } from "@/hooks/api/marketing-settings";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import {
  Checkbox,
  Heading,
  Input,
  Label,
  RadioGroup,
  Text,
} from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import type { FC } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { MARKETING_SEND_MODES } from "../../constants";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import type { MarketingCustomSendFormData } from "../../schemas";
import { audienceOf, withPick } from "../utils";
import { FlowSteps } from "./flow-steps";

type CustomDeliveryStepProps = {
  form: UseFormReturn<MarketingCustomSendFormData>;
};

/**
 * Bước 3, Cách gửi: once or for every new match, the steps each customer
 * goes through, when they stop, and the send's name.
 */
export const CustomDeliveryStep: FC<CustomDeliveryStepProps> = ({ form }) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const { workspaceSlug } = useWorkspaceParams();
  const { settings } = useMarketingSettings(workspaceSlug);

  const [match, conditions, excluded, only] = useWatch({
    control: form.control,
    name: ["match", "conditions", "excludedCustomerIds", "onlyCustomerIds"],
  });

  // Bước 1 counted the same audience, so this reads its cached count.
  const { preview } = useMarketingAudiencePreview(
    workspaceSlug,
    withPick(audienceOf(match, conditions), { excluded, only }),
  );

  return (
    <div className="flex w-full max-w-[720px] flex-col gap-y-8">
      <Heading>{t("marketing.custom.steps.delivery")}</Heading>
      <Form.Field
        control={form.control}
        name="mode"
        render={({ field: { onChange, ...field } }) => (
          <Form.Item>
            <Form.Control>
              <RadioGroup
                {...field}
                onValueChange={onChange}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              >
                {[...MARKETING_SEND_MODES].reverse().map((value) => (
                  <RadioGroup.ChoiceBox
                    key={value}
                    value={value}
                    label={t(`marketing.custom.delivery.${value}.label`)}
                    description={t(`marketing.custom.delivery.${value}.hint`, {
                      value: preview ? f.number(preview.count) : "",
                    })}
                  />
                ))}
              </RadioGroup>
            </Form.Control>
          </Form.Item>
        )}
      />
      <FlowSteps form={form} />
      <div className="flex flex-col gap-y-3">
        <Text size="small" weight="plus">
          {t("marketing.custom.stop.title")}
        </Text>
        {(["stopOnOrder", "stopOnReply"] as const).map((name) => (
          <Form.Field
            key={name}
            control={form.control}
            name={name}
            render={({ field: { value, onChange, ...field } }) => (
              <Form.Item>
                <div className="flex items-center gap-x-2">
                  <Form.Control>
                    <Checkbox
                      {...field}
                      checked={value}
                      onCheckedChange={(on) => onChange(on === true)}
                    />
                  </Form.Control>
                  <Form.Label>
                    {t(
                      `marketing.custom.stop.${name === "stopOnOrder" ? "order" : "reply"}`,
                    )}
                  </Form.Label>
                </div>
              </Form.Item>
            )}
          />
        ))}
        {/* Opting out always stops every send; the box only says so. */}
        <div className="flex items-center gap-x-2">
          <Checkbox id="stop-opt-out" checked disabled />
          <Label
            htmlFor="stop-opt-out"
            size="small"
            className="text-ui-fg-muted"
          >
            {t("marketing.custom.stop.optOut")}
          </Label>
        </div>
      </div>
      <Form.Field
        control={form.control}
        name="name"
        render={({ field }) => (
          <Form.Item>
            <Form.Label>{t("marketing.custom.delivery.name")}</Form.Label>
            <Form.Control>
              <Input
                {...field}
                placeholder={t("marketing.custom.delivery.namePlaceholder")}
              />
            </Form.Control>
            <Form.ErrorMessage />
          </Form.Item>
        )}
      />
      {settings && (
        <Text size="small" className="text-ui-fg-subtle">
          {t("marketing.custom.delivery.hours", {
            from: settings.sendFrom,
            to: settings.sendTo,
          })}
        </Text>
      )}
    </div>
  );
};
