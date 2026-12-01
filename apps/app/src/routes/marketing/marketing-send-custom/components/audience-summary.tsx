import { ChevronRightMini, Users } from "@medusajs/icons";
import { useStackedModal } from "@/components/modals/stacked-modal-provider";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import {
  useMarketingAudiencePreview,
  type MarketingAudiencePreviewResponseDto,
} from "@/hooks/api/marketing-sends";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { Button, Checkbox, clx, Skeleton, Switch, Text } from "@medusajs/ui";
import { Form, NoRecords, NoResults } from "@repo/ui/common-components";
import { useMemo, useState, type FC } from "react";
import { useFormState, useWatch, type UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useDebounceValue } from "usehooks-ts";
import {
  SEND_CUSTOMERS_DRAWER,
  SendCustomersDrawer,
} from "../../marketing-send-create/components/send-customers-drawer";
import type { MarketingCustomSendFormData } from "../../schemas";
import type { CustomerPick } from "../../types";
import { pickedOf } from "../../utils";
import {
  audienceOf,
  pagesOf,
  withoutCardRows,
  withPages,
  withPick,
} from "../utils";

type Page = MarketingAudiencePreviewResponseDto["pages"][number];

/** Typing a number recounts once the shop pauses. */
const RECOUNT_DELAY_MS = 300;

type AudienceSummaryProps = {
  form: UseFormReturn<MarketingCustomSendFormData>;
};

/**
 * "Sẽ gửi cho": who the rows reach now, the pages to send from, and who
 * Ecbot leaves out. Unticking a page keeps a trang row of the rest.
 */
export const AudienceSummary: FC<AudienceSummaryProps> = ({ form }) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const { workspaceSlug } = useWorkspaceParams();
  const { setIsOpen } = useStackedModal();
  const [page, setPage] = useState<Page>();

  const [match, conditions, excluded, only] = useWatch({
    control: form.control,
    name: ["match", "conditions", "excludedCustomerIds", "onlyCustomerIds"],
  });

  const pick: CustomerPick = { excluded, only };
  // Who the shop ticked or unticked, as opposed to who matches.
  const picking = only !== null || excluded.length > 0;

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
      base: audienceOf(m, withoutCardRows(rows)),
      audience: audienceOf(m, rows),
    };
  }, [key]);

  const enabled = base.conditions.length > 0;

  // The page list comes from the rows alone, so an unticked one stays.
  const pages = useMarketingAudiencePreview(workspaceSlug, base, {
    enabled,
  });

  // Everyone the rows reach before any ticking: the drawer's banner.
  const everyone = useMarketingAudiencePreview(workspaceSlug, audience, {
    enabled,
  });

  const { preview, isLoading, isError } = useMarketingAudiencePreview(
    workspaceSlug,
    withPick(audience, pick),
    { enabled },
  );

  const rows = pages.preview?.pages ?? [];
  const all = rows.map((row) => row.accountId);
  const ticked = pagesOf(conditions, all);

  const open = (value?: Page) => {
    setPage(value);
    setIsOpen(SEND_CUSTOMERS_DRAWER, true);
  };

  const tick = (accountId: string, on: boolean) => {
    const next = on
      ? [...ticked, accountId]
      : ticked.filter((p) => p !== accountId);

    form.setValue("conditions", withPages(conditions, next, all), {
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
        ) : preview?.count === 0 && !picking ? (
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
            <div className="bg-ui-bg-base shadow-borders-base divide-ui-border-base flex flex-col divide-y overflow-hidden rounded-lg">
              {rows.map((row) => {
                const on = ticked.includes(row.accountId);
                const label = `${channelOf(row.platform).label}: ${row.name}`;

                return (
                  <div
                    key={row.accountId}
                    className="flex items-center gap-x-3 ps-3"
                  >
                    {match === "ALL" && (
                      <Checkbox
                        aria-label={label}
                        checked={on}
                        // One channel always stays ticked.
                        disabled={on && ticked.length === 1}
                        onCheckedChange={(value) =>
                          tick(row.accountId, value === true)
                        }
                      />
                    )}
                    {/* Like Gửi nhanh: a page opens its customers to untick. */}
                    <button
                      type="button"
                      disabled={!on}
                      aria-label={t("marketing.custom.audience.openChannel", {
                        channel: label,
                      })}
                      onClick={() => open(row)}
                      className="hover:bg-ui-bg-base-hover focus-visible:bg-ui-bg-base-hover txt-compact-small flex flex-1 items-center gap-x-3 py-2.5 pe-3 text-start outline-none transition-fg disabled:cursor-default disabled:hover:bg-transparent"
                    >
                      <PlatformIcon type={row.platform} />
                      <span className="min-w-0 flex-1 truncate">
                        {row.name}
                      </span>
                      <span
                        className={clx(
                          "tabular-nums",
                          on
                            ? "text-ui-fg-base"
                            : "text-ui-fg-muted line-through",
                        )}
                      >
                        {on
                          ? pickedOf(
                              // Still loading: the total, not 0 ticked.
                              picking && preview
                                ? (preview.pages.find(
                                    (p) => p.accountId === row.accountId,
                                  )?.count ?? 0)
                                : undefined,
                              row.count,
                              f.number,
                            )
                          : f.number(row.count)}
                      </span>
                      <ChevronRightMini
                        className={clx("text-ui-fg-muted", !on && "invisible")}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {preview && preview.excluded.total > 0 && (
          <Text size="small" className="text-ui-fg-subtle">
            {t("marketing.custom.audience.excluded", {
              value: f.number(preview.excluded.total),
            })}
          </Text>
        )}
        {pickError && (
          <Text size="small" className="text-ui-fg-error">
            {pickError}
          </Text>
        )}
        {preview && (preview.count > 0 || picking) && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="small"
              variant="secondary"
              onClick={() => open(undefined)}
            >
              {t("marketing.custom.audience.viewCustomers")}
            </Button>
            {picking && (
              <Button
                type="button"
                size="small"
                variant="transparent"
                onClick={() => setPick({ excluded: [], only: null })}
              >
                {t("marketing.send.audience.tickAll")}
              </Button>
            )}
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
        accountId={page?.accountId}
        channels={pages.preview?.channels ?? []}
        total={everyone.preview?.count ?? 0}
        pick={pick}
        onPickChange={setPick}
      />
    </div>
  );
};
