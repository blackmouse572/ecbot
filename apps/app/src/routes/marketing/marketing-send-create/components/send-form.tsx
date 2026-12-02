import { RouteDrawer, useRouteModal } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import type { MarketingOverviewTodoDto } from "@/hooks/api/marketing-overview";
import {
  useCreateMarketingSend,
  useDraftMarketingSend,
  type MarketingSendDraftRequestDto,
  type MarketingSendGetResponseDto,
} from "@/hooks/api/marketing-sends";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, InlineTip, RadioGroup, toast } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import { useEffect, useRef, type FC } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { MARKETING_SEND_MODES, MARKETING_SEND_NAME_MAX } from "../../constants";
import { withPick } from "../../marketing-send-custom/utils";
import { copyNameOf } from "../../utils";
import {
  marketingSendFormSchema,
  type MarketingSendFormData,
} from "../../schemas";
import { SendAudience } from "./send-audience";
import { SendMessage } from "./send-message";
import { SendStep } from "./send-step";

type Preset = MarketingOverviewTodoDto["key"];

type Rewrite = NonNullable<MarketingSendDraftRequestDto["rewrite"]>;

type SendFormProps = {
  preset: Preset;
  /** Nhân bản: the send whose text and mode fill the form. */
  copy?: MarketingSendGetResponseDto;
};

export const SendForm: FC<SendFormProps> = ({ preset, copy }) => {
  const { t, i18n } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { handleSuccess } = useRouteModal();
  const create = useCreateMarketingSend(workspaceSlug);
  const draft = useDraftMarketingSend(workspaceSlug);

  const form = useForm<MarketingSendFormData>({
    resolver: zodResolver(marketingSendFormSchema),
    defaultValues: {
      offer: "",
      text: copy?.text ?? "",
      tone: "FRIENDLY",
      mode: copy?.mode ?? "AUTO",
      excludedCustomerIds: [],
      onlyCustomerIds: null,
    },
  });

  /** Ask the AI for a text; with a rewrite, it works on the current one. */
  const write = async (rewrite?: Rewrite) => {
    const { offer, text, tone } = form.getValues();
    const previous = text.trim();

    const body: MarketingSendDraftRequestDto = {
      preset,
      offer: offer.trim() || undefined,
      tone,
      language: i18n.language === "en" ? "en" : "vi",
    };

    if (rewrite && previous) {
      body.previous = previous;
      body.rewrite = rewrite;
    }

    try {
      const result = await draft.mutateAsync(body);
      form.setValue("text", result.text, {
        shouldDirty: true,
        shouldValidate: true,
      });
    } catch (error) {
      toast.error(
        readApiError(error).message ?? t("marketing.send.errors.draft"),
      );
    }
  };

  // Ecbot drafts the first text as the drawer opens, unless it is a copy.
  const drafted = useRef(!!copy);
  useEffect(() => {
    if (drafted.current) return;
    drafted.current = true;
    void write();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mode = form.watch("mode");

  const handleSubmit = form.handleSubmit(async (data) => {
    try {
      await create.mutateAsync({
        preset,
        // The offer tells this send apart in Đã gửi; without one, the copy's
        // name or the stage.
        name: (
          data.offer.trim() ||
          (copy
            ? copyNameOf(copy.name, (name) =>
                t("marketing.sends.duplicate.name", { name }),
              )
            : t(`marketing.send.preset.${preset}.title`))
        ).slice(0, MARKETING_SEND_NAME_MAX),
        mode: data.mode,
        text: data.text,
        ...withPick(
          {},
          { excluded: data.excludedCustomerIds, only: data.onlyCustomerIds },
        ),
      });
      toast.success(
        t(
          data.mode === "AUTO"
            ? "marketing.send.created.AUTO"
            : "marketing.send.created.ONCE",
        ),
      );
      handleSuccess();
    } catch (error) {
      toast.error(
        readApiError(error).message ?? t("marketing.send.errors.create"),
      );
    }
  });

  return (
    <RouteDrawer.Form form={form}>
      <KeyboundForm
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col overflow-hidden"
      >
        <RouteDrawer.Body className="flex flex-1 flex-col gap-y-8 overflow-y-auto">
          {copy && (
            <InlineTip label={t("marketing.sends.duplicate.tipLabel")}>
              {t("marketing.sends.duplicate.tipPreset", { name: copy.name })}
            </InlineTip>
          )}
          <SendAudience form={form} preset={preset} />
          <SendMessage form={form} drafting={draft.isPending} onWrite={write} />
          <SendStep step={3} title={t("marketing.send.mode.title")}>
            <Form.Field
              control={form.control}
              name="mode"
              render={({ field: { onChange, ...field } }) => (
                <Form.Item>
                  <Form.Control>
                    <RadioGroup
                      {...field}
                      onValueChange={onChange}
                      className="flex flex-col gap-y-2"
                    >
                      {MARKETING_SEND_MODES.map((value) => (
                        <RadioGroup.ChoiceBox
                          key={value}
                          value={value}
                          label={t(`marketing.send.mode.${value}.label`)}
                          description={t(`marketing.send.mode.${value}.hint`)}
                        />
                      ))}
                    </RadioGroup>
                  </Form.Control>
                </Form.Item>
              )}
            />
            <InlineTip label={t("marketing.send.mode.limitsLabel")}>
              {t("marketing.send.mode.limits")}
            </InlineTip>
          </SendStep>
        </RouteDrawer.Body>
        <RouteDrawer.Footer>
          <div className="flex items-center justify-end gap-x-2">
            <RouteDrawer.Close asChild>
              <Button size="small" variant="secondary" type="button">
                {t("actions.cancel")}
              </Button>
            </RouteDrawer.Close>
            <Button
              size="small"
              type="submit"
              isLoading={create.isPending}
              disabled={draft.isPending}
            >
              {t(`marketing.send.submit.${mode}`)}
            </Button>
          </div>
        </RouteDrawer.Footer>
      </KeyboundForm>
    </RouteDrawer.Form>
  );
};
