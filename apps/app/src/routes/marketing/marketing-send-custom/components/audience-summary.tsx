import { Users } from "@medusajs/icons";
import { useStackedModal } from "@/components/modals/stacked-modal-provider";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { useMarketingAudiencePreview } from "@/hooks/api/marketing-sends";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import {
  Button,
  Checkbox,
  clx,
  Label,
  Skeleton,
  Switch,
  Text,
} from "@medusajs/ui";
import { Form, NoRecords, NoResults } from "@repo/ui/common-components";
import { useMemo, type FC } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useDebounceValue } from "usehooks-ts";
import {
  SEND_CUSTOMERS_DRAWER,
  SendCustomersDrawer,
} from "../../marketing-send-create/components/send-customers-drawer";
import type { MarketingCustomSendFormData } from "../../schemas";
import {
  audienceOf,
  channelsOf,
  withChannels,
  withoutChannels,
} from "../utils";

/** Typing a number recounts once the shop pauses. */
const RECOUNT_DELAY_MS = 300;

type AudienceSummaryProps = {
  form: UseFormReturn<MarketingCustomSendFormData>;
};

/**
 * "Sẽ gửi cho": who the rows reach now, the channels to send on, and who
 * Ecbot leaves out. Unticking a channel keeps a Kênh row of the rest.
 */
export const AudienceSummary: FC<AudienceSummaryProps> = ({ form }) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const { workspaceSlug } = useWorkspaceParams();
  const { setIsOpen } = useStackedModal();

  const [match, conditions, excluded] = useWatch({
    control: form.control,
    name: ["match", "conditions", "excludedCustomerIds"],
  });

  const [key] = useDebounceValue(
    JSON.stringify([match, conditions]),
    RECOUNT_DELAY_MS,
  );

  const { base, audience } = useMemo(() => {
    // SAFETY: key is the JSON of [match, conditions] made just above.
    const [m, rows] = JSON.parse(key) as [
      MarketingCustomSendFormData["match"],
      MarketingCustomSendFormData["conditions"],
    ];

    return {
      base: audienceOf(m, withoutChannels(rows)),
      audience: audienceOf(m, rows),
    };
  }, [key]);

  const enabled = base.conditions.length > 0;

  // The channel list comes from the rows alone, so an unticked one stays.
  const channels = useMarketingAudiencePreview(workspaceSlug, base, {
    enabled,
  });

  const { preview, isLoading, isError } = useMarketingAudiencePreview(
    workspaceSlug,
    { ...audience, excludedCustomerIds: excluded },
    { enabled },
  );

  const rows = channels.preview?.channels ?? [];
  // SAFETY: platforms are account types, kept as plain strings in the rows.
  const all = rows.map((row) => row.platform as string);
  const ticked = channelsOf(conditions, all);

  const tick = (platform: string, on: boolean) => {
    const next = on
      ? [...ticked, platform]
      : ticked.filter((p) => p !== platform);

    form.setValue("conditions", withChannels(conditions, next, all), {
      shouldDirty: true,
    });
  };

  return (
    <div className="flex flex-col gap-y-4">
      <div className="bg-ui-bg-subtle shadow-borders-base flex flex-col gap-y-4 rounded-lg p-4">
        {!enabled ? (
          <NoRecords
            size="small"
            icon={<Users />}
            title={t("marketing.custom.audience.emptyTitle")}
            message={t("marketing.custom.audience.incomplete")}
            className="py-4"
          />
        ) : preview?.count === 0 ? (
          <NoResults
            title={t("marketing.custom.audience.noMatchTitle")}
            message={t("marketing.custom.audience.noMatch")}
            className="py-4"
          />
        ) : (
          <div>
            <Text size="small" className="text-ui-fg-subtle">
              {t("marketing.custom.audience.willSend")}
            </Text>
            {isLoading ? (
              <Skeleton className="h-7 w-24" />
            ) : isError || !preview ? (
              <Text size="small" className="text-ui-fg-error">
                {t("marketing.send.audience.error")}
              </Text>
            ) : (
              <Text
                size="xlarge"
                weight="plus"
                className="tabular-nums"
                data-testid="custom-audience-count"
              >
                {t("marketing.custom.audience.count", {
                  value: f.number(preview.count),
                })}
              </Text>
            )}
          </div>
        )}
        {rows.length > 0 && (
          <div className="flex flex-col gap-y-2">
            <Text size="small" weight="plus">
              {t("marketing.custom.audience.channels")}
            </Text>
            {rows.map((row) => {
              const on = ticked.includes(row.platform);
              const id = `custom-channel-${row.platform}`;

              return (
                <div
                  key={row.platform}
                  className="bg-ui-bg-component shadow-borders-base flex items-center gap-x-3 rounded-md px-3 py-2"
                >
                  {match === "ALL" && (
                    <Checkbox
                      id={id}
                      checked={on}
                      // One channel always stays ticked.
                      disabled={on && ticked.length === 1}
                      onCheckedChange={(value) =>
                        tick(row.platform, value === true)
                      }
                    />
                  )}
                  <PlatformIcon type={row.platform} />
                  <Label htmlFor={id} size="small" className="flex-1">
                    {channelOf(row.platform).label}
                  </Label>
                  <Text
                    size="small"
                    className={clx(
                      "tabular-nums",
                      !on && "text-ui-fg-muted line-through",
                    )}
                  >
                    {f.number(row.count)}
                  </Text>
                </div>
              );
            })}
          </div>
        )}
        {preview && preview.excluded.total > 0 && (
          <Text size="small" className="text-ui-fg-subtle">
            {t("marketing.custom.audience.excluded", {
              value: f.number(preview.excluded.total),
            })}
          </Text>
        )}
        {excluded.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2">
            <Text size="small" className="text-ui-fg-subtle">
              {t("marketing.send.audience.unticked", {
                count: excluded.length,
              })}
            </Text>
            <Button
              type="button"
              size="small"
              variant="transparent"
              onClick={() =>
                form.setValue("excludedCustomerIds", [], { shouldDirty: true })
              }
            >
              {t("marketing.send.audience.tickAll")}
            </Button>
          </div>
        )}
        {preview && preview.count > 0 && (
          <div>
            <Button
              type="button"
              size="small"
              variant="secondary"
              onClick={() => setIsOpen(SEND_CUSTOMERS_DRAWER, true)}
            >
              {t("marketing.custom.audience.viewCustomers")}
            </Button>
          </div>
        )}
      </div>
      <Form.Field
        control={form.control}
        name="saveAudience"
        render={({ field: { value, onChange, ...field } }) => (
          <Form.Item>
            <div className="flex items-center gap-x-2">
              <Form.Control>
                <Switch {...field} checked={value} onCheckedChange={onChange} />
              </Form.Control>
              <Form.Label>{t("marketing.custom.audience.save")}</Form.Label>
            </div>
          </Form.Item>
        )}
      />
      <SendCustomersDrawer
        audience={audience}
        channels={rows}
        excluded={excluded}
        onExcludedChange={(ids) =>
          form.setValue("excludedCustomerIds", ids, {
            shouldDirty: true,
            shouldValidate: true,
          })
        }
      />
    </div>
  );
};
