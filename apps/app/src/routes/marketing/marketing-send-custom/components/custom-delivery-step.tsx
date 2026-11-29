import { useMarketingAudiencePreview } from "@/hooks/api/marketing-sends";
import { useMarketingSettings } from "@/hooks/api/marketing-settings";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Heading, Input, RadioGroup, Text } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import type { FC } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { MARKETING_SEND_MODES } from "../../constants";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import type { MarketingCustomSendFormData } from "../../schemas";
import { audienceOf, withExcluded } from "../utils";

type CustomDeliveryStepProps = {
  form: UseFormReturn<MarketingCustomSendFormData>;
};

/** Bước 3, Cách gửi: once or for every new match, and the send's name. */
export const CustomDeliveryStep: FC<CustomDeliveryStepProps> = ({ form }) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const { workspaceSlug } = useWorkspaceParams();
  const { settings } = useMarketingSettings(workspaceSlug);

  const [match, conditions, excluded] = useWatch({
    control: form.control,
    name: ["match", "conditions", "excludedCustomerIds"],
  });

  // Bước 1 counted the same audience, so this reads its cached count.
  const { preview } = useMarketingAudiencePreview(
    workspaceSlug,
    withExcluded(audienceOf(match, conditions), excluded),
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
