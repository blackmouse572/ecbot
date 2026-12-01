import { useStackedModal } from "@/components/modals/stacked-modal-provider";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import type { MarketingOverviewTodoDto } from "@/hooks/api/marketing-overview";
import {
  useMarketingAudiencePreview,
  type MarketingAudiencePreviewResponseDto,
} from "@/hooks/api/marketing-sends";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { Skeleton, Text } from "@medusajs/ui";
import { useState, type FC } from "react";
import { useFormState, useWatch, type UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import type { MarketingSendFormData } from "../../schemas";
import type { CustomerPick } from "../../types";
import { pickedOf } from "../../utils";
import { withPick } from "../../marketing-send-custom/utils";
import {
  SEND_CUSTOMERS_DRAWER,
  SendCustomersDrawer,
} from "./send-customers-drawer";
import { SendStep } from "./send-step";

type Platform =
  MarketingAudiencePreviewResponseDto["channels"][number]["platform"];

type SendAudienceProps = {
  form: UseFormReturn<MarketingSendFormData>;
  preset: MarketingOverviewTodoDto["key"];
};

/**
 * Gửi cho ai: how many customers the stage reaches now, by channel. A
 * channel opens its customers, where the shop can untick some.
 */
export const SendAudience: FC<SendAudienceProps> = ({ form, preset }) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const { workspaceSlug } = useWorkspaceParams();
  const { setIsOpen } = useStackedModal();
  const [platform, setPlatform] = useState<Platform>();

  const [excluded, only] = useWatch({
    control: form.control,
    name: ["excludedCustomerIds", "onlyCustomerIds"],
  });

  const pick: CustomerPick = { excluded, only };

  const { errors } = useFormState({
    control: form.control,
    name: ["excludedCustomerIds", "onlyCustomerIds"],
  });

  const pickError =
    errors.excludedCustomerIds?.message ?? errors.onlyCustomerIds?.message;

  const setPick = (next: CustomerPick) => {
    const options = { shouldDirty: true, shouldValidate: true };

    form.setValue("excludedCustomerIds", next.excluded, options);
    form.setValue("onlyCustomerIds", next.only, options);
  };

  // The chips stay put however many the shop unticks.
  const everyone = useMarketingAudiencePreview(workspaceSlug, { preset });

  const { preview, isLoading, isError } = useMarketingAudiencePreview(
    workspaceSlug,
    withPick({ preset }, pick),
  );

  const reached = (platform: Platform) =>
    preview?.channels.find((c) => c.platform === platform)?.count ?? 0;

  const channels = everyone.preview?.channels ?? [];

  const left = preview?.excluded.reasons.filter((r) => r.count > 0) ?? [];

  const open = (value: Platform) => {
    setPlatform(value);
    setIsOpen(SEND_CUSTOMERS_DRAWER, true);
  };

  return (
    <SendStep step={1} title={t("marketing.send.audience.title")}>
      {isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : isError || !preview ? (
        <Text size="small" className="text-ui-fg-error">
          {t("marketing.send.audience.error")}
        </Text>
      ) : (
        <>
          <Text size="base" weight="plus" data-testid="send-audience-count">
            {t(`marketing.overview.todos.${preset}.title`, {
              count: preview.count,
              value: f.number(preview.count),
            })}
          </Text>
          {channels.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {channels.map((channel) => (
                <button
                  type="button"
                  key={channel.platform}
                  onClick={() => open(channel.platform)}
                  className="bg-ui-bg-component shadow-borders-base txt-compact-small hover:bg-ui-bg-component-hover focus-visible:shadow-borders-interactive-with-focus flex items-center gap-x-1.5 rounded-md px-2 py-1 outline-none transition-colors"
                >
                  <PlatformIcon type={channel.platform} />
                  {channelOf(channel.platform).label}
                  <span className="text-ui-fg-subtle tabular-nums">
                    {pickedOf(
                      only || excluded.length > 0
                        ? reached(channel.platform)
                        : undefined,
                      channel.count,
                      f.number,
                    )}
                  </span>
                </button>
              ))}
            </div>
          )}
          {(only || excluded.length > 0) && (
            <Text size="small" className="text-ui-fg-subtle">
              {only
                ? t("marketing.send.audience.onlyTicked", {
                    count: only.length,
                  })
                : t("marketing.send.audience.unticked", {
                    count: excluded.length,
                  })}{" "}
              {/* An inline link in the sentence, not a button on its own row. */}
              <button
                type="button"
                onClick={() => setPick({ excluded: [], only: null })}
                className="text-ui-fg-interactive hover:text-ui-fg-interactive-hover txt-compact-small-plus rounded-sm underline-offset-2 outline-none hover:underline focus-visible:shadow-borders-focus"
              >
                {t("marketing.send.audience.tickAll")}
              </button>
            </Text>
          )}
          {/* No field holds the lists, so their errors show here. */}
          {pickError && (
            <Text size="small" className="text-ui-fg-error">
              {pickError}
            </Text>
          )}
          {left.length > 0 && (
            <Text size="small" className="text-ui-fg-subtle">
              {t("marketing.send.audience.excluded", {
                value: f.number(preview.excluded.total),
                reasons: left
                  .map(
                    (r) =>
                      `${f.number(r.count)} ${t(`marketing.exclusion.${r.reason}`)}`,
                  )
                  .join(", "),
              })}
            </Text>
          )}
          <SendCustomersDrawer
            audience={{ preset }}
            platform={platform}
            channels={channels}
            total={everyone.preview?.count ?? 0}
            pick={pick}
            onPickChange={setPick}
          />
        </>
      )}
    </SendStep>
  );
};
