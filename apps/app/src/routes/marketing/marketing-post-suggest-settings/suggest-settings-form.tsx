import { NoteTextarea } from "@/components/common/note-textarea";
import { RouteDrawer, useRouteModal } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import { useAccounts } from "@/hooks/api/accounts";
import {
  useUpdateMarketingPostSuggestSettings,
  type MarketingPostSuggestSettingsResponseDto,
} from "@/hooks/api/marketing-posts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Checkbox, clx, Input, Label, Text, toast } from "@medusajs/ui";
import { Form, SwitchBox } from "@repo/ui/common-components";
import { useMemo, type FC } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { PostAccountPicker } from "../components/post-compose/post-account-picker";
import { isPostAccount } from "../components/post-compose/utils";
import {
  MARKETING_POST_SUGGEST_MAX_PER_WEEK,
  MARKETING_POST_SUGGEST_SOURCES,
  MARKETING_POST_WEEKDAYS,
} from "../constants";
import {
  marketingPostSuggestSchema,
  type MarketingPostSuggestFormData,
} from "../schemas";

type Props = { settings: MarketingPostSuggestSettingsResponseDto };

export const SuggestSettingsForm: FC<Props> = ({ settings }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { handleSuccess } = useRouteModal();
  const update = useUpdateMarketingPostSuggestSettings(workspaceSlug);
  const { accounts: all } = useAccounts({ perPage: 100 } as never);
  const accounts = useMemo(
    () =>
      (all ?? []).filter(
        (account) => isPostAccount(account.type) && account.status === "ACTIVE",
      ),
    [all],
  );

  const form = useForm<MarketingPostSuggestFormData>({
    resolver: zodResolver(marketingPostSuggestSchema),
    defaultValues: {
      enabled: settings.enabled,
      perWeek: settings.perWeek,
      time: settings.time,
      days: settings.days,
      accountIds: settings.accountIds,
      sources: settings.sources,
      avoid: settings.avoid ?? "",
    },
  });
  const days = useWatch({ control: form.control, name: "days" });

  const handleSubmit = form.handleSubmit(async (data) => {
    try {
      await update.mutateAsync({ ...data, avoid: data.avoid || null });
      toast.success(t("marketing.suggestSettings.saved"));
      handleSuccess();
    } catch (error) {
      toast.error(
        readApiError(error).message ?? t("marketing.suggestSettings.error"),
      );
    }
  });

  return (
    <RouteDrawer.Form form={form}>
      <KeyboundForm
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col overflow-hidden"
      >
        <RouteDrawer.Body className="flex flex-1 flex-col gap-y-6 overflow-y-auto">
          <SwitchBox
            control={form.control}
            name="enabled"
            label={t("marketing.suggestSettings.enabled")}
            description={t("marketing.suggestSettings.enabledHint")}
          />
          <div className="grid grid-cols-2 gap-4">
            <Form.Field
              control={form.control}
              name="perWeek"
              render={({ field: { value, onChange, ...field } }) => (
                <Form.Item>
                  <Form.Label>
                    {t("marketing.suggestSettings.perWeek")}
                  </Form.Label>
                  <Form.Control>
                    <Input
                      {...field}
                      type="number"
                      min={1}
                      // Never more posts than ticked days.
                      max={Math.min(
                        MARKETING_POST_SUGGEST_MAX_PER_WEEK,
                        Math.max(days.length, 1),
                      )}
                      className="tabular-nums"
                      value={Number.isNaN(value) ? "" : value}
                      onChange={(event) => onChange(event.target.valueAsNumber)}
                    />
                  </Form.Control>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />
            <Form.Field
              control={form.control}
              name="time"
              render={({ field }) => (
                <Form.Item>
                  <Form.Label>{t("marketing.suggestSettings.time")}</Form.Label>
                  <Form.Control>
                    <Input {...field} type="time" className="tabular-nums" />
                  </Form.Control>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />
          </div>
          <Form.Field
            control={form.control}
            name="days"
            render={({ field: { value, onChange } }) => (
              <Form.Item>
                <Form.Label>{t("marketing.suggestSettings.days")}</Form.Label>
                <div
                  role="group"
                  aria-label={t("marketing.suggestSettings.days")}
                  className="flex flex-wrap gap-2"
                >
                  {MARKETING_POST_WEEKDAYS.map((day) => {
                    const on = value.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={on}
                        onClick={() => {
                          const next = on
                            ? value.filter((other) => other !== day)
                            : [...value, day].sort();
                          onChange(next);
                          // Cap Số bài mỗi tuần at the ticked days.
                          const perWeek = form.getValues("perWeek");
                          if (next.length && perWeek > next.length) {
                            form.setValue("perWeek", next.length);
                          }
                        }}
                        className={clx(
                          "txt-compact-small-plus focus-visible:shadow-borders-focus h-8 min-w-10 rounded-full px-3 outline-none transition-colors",
                          on
                            ? "bg-ui-bg-base text-ui-fg-base shadow-borders-interactive-with-active"
                            : "bg-ui-bg-component text-ui-fg-subtle hover:bg-ui-bg-component-hover",
                        )}
                      >
                        {t(`marketing.suggestSettings.weekdays.${day}`)}
                      </button>
                    );
                  })}
                </div>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
          <Form.Field
            control={form.control}
            name="accountIds"
            render={({ field: { value, onChange } }) => (
              <Form.Item>
                <Form.Label>{t("marketing.compose.accounts")}</Form.Label>
                {accounts.length ? (
                  <PostAccountPicker
                    accounts={accounts}
                    value={value}
                    onChange={onChange}
                    label={t("marketing.compose.accounts")}
                  />
                ) : (
                  <Text size="small" className="text-ui-fg-subtle">
                    {t("marketing.compose.noAccounts")}
                  </Text>
                )}
                <Form.Hint>
                  {t("marketing.suggestSettings.accountsHint")}
                </Form.Hint>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
          <Form.Field
            control={form.control}
            name="sources"
            render={({ field: { value, onChange } }) => (
              <Form.Item>
                <Form.Label>
                  {t("marketing.suggestSettings.sources")}
                </Form.Label>
                <div className="flex flex-col gap-y-2">
                  {MARKETING_POST_SUGGEST_SOURCES.map((source) => (
                    <div key={source} className="flex items-center gap-x-2">
                      <Checkbox
                        id={`suggest-source-${source}`}
                        checked={value.includes(source)}
                        onCheckedChange={(checked) =>
                          onChange(
                            checked
                              ? [...value, source]
                              : value.filter((other) => other !== source),
                          )
                        }
                      />
                      <Label
                        htmlFor={`suggest-source-${source}`}
                        size="small"
                        weight="regular"
                      >
                        {t(`marketing.suggestSettings.source.${source}`)}
                      </Label>
                    </div>
                  ))}
                </div>
              </Form.Item>
            )}
          />
          <Form.Field
            control={form.control}
            name="avoid"
            render={({ field }) => (
              <Form.Item>
                <Form.Label optional>
                  {t("marketing.suggestSettings.avoid")}
                </Form.Label>
                <Form.Control>
                  <NoteTextarea
                    {...field}
                    rows={3}
                    placeholder={t(
                      "marketing.suggestSettings.avoidPlaceholder",
                    )}
                  />
                </Form.Control>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
        </RouteDrawer.Body>
        <RouteDrawer.Footer>
          <div className="flex items-center justify-end gap-x-2">
            <RouteDrawer.Close asChild>
              <Button size="small" variant="secondary" type="button">
                {t("actions.cancel")}
              </Button>
            </RouteDrawer.Close>
            <Button size="small" type="submit" isLoading={update.isPending}>
              {t("actions.save")}
            </Button>
          </div>
        </RouteDrawer.Footer>
      </KeyboundForm>
    </RouteDrawer.Form>
  );
};
