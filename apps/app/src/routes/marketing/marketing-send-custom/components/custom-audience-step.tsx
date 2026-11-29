import { Heading, InlineTip } from "@medusajs/ui";
import type { FC } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import type { MarketingCustomSendFormData } from "../../schemas";
import { AudienceConditions } from "./audience-conditions";
import { AudienceSummary } from "./audience-summary";
import { AudienceTemplates } from "./audience-templates";

type CustomAudienceStepProps = {
  form: UseFormReturn<MarketingCustomSendFormData>;
};

/** Bước 1, Gửi cho ai: the rows on the left, who they reach on the right. */
export const CustomAudienceStep: FC<CustomAudienceStepProps> = ({ form }) => {
  const { t } = useTranslation();

  return (
    <div className="grid w-full max-w-[1040px] grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex min-w-0 flex-col gap-y-8">
        <Heading>{t("marketing.custom.steps.audience")}</Heading>
        <AudienceTemplates
          onApply={(match, conditions) => {
            form.setValue("match", match, { shouldDirty: true });
            form.setValue("conditions", conditions, { shouldDirty: true });
            form.clearErrors("conditions");
          }}
        />
        <AudienceConditions form={form} />
        <InlineTip label={t("marketing.custom.audience.alwaysLabel")}>
          {t("marketing.custom.audience.always")}
        </InlineTip>
      </div>
      <AudienceSummary form={form} />
    </div>
  );
};
