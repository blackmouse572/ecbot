import { RouteFocusModal, useRouteModal } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import { useCreateMarketingSavedAudience } from "@/hooks/api/marketing-audiences";
import {
  useCreateMarketingSend,
  useDraftMarketingSend,
  type MarketingSendDraftRequestDto,
} from "@/hooks/api/marketing-sends";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { ROUTES } from "@/routes/constants";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, ProgressTabs, toast, type ProgressStatus } from "@medusajs/ui";
import { useState } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  marketingCustomSendSchema,
  type MarketingCustomSendFormData,
} from "../../schemas";
import { audienceOf } from "../utils";
import { CustomAudienceStep } from "./custom-audience-step";
import { CustomDeliveryStep } from "./custom-delivery-step";
import { CustomMessageStep } from "./custom-message-step";

type Rewrite = NonNullable<MarketingSendDraftRequestDto["rewrite"]>;

const STEPS = ["AUDIENCE", "MESSAGE", "DELIVERY"] as const;

type Step = (typeof STEPS)[number];

/** What each step checks before the next one opens. */
const STEP_FIELDS: Record<Step, FieldPath<MarketingCustomSendFormData>[]> = {
  AUDIENCE: ["conditions", "excludedCustomerIds"],
  MESSAGE: ["offer", "text"],
  DELIVERY: ["mode", "name"],
};

const STEP_LABEL: Record<Step, string> = {
  AUDIENCE: "marketing.custom.steps.audience",
  MESSAGE: "marketing.custom.steps.message",
  DELIVERY: "marketing.custom.steps.delivery",
};

/**
 * Tạo tuỳ chỉnh: the shop picks who to send to by conditions, Ecbot drafts
 * the message, and the shop sends once or for every new match.
 */
export const CustomSendForm = () => {
  const { t, i18n } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { handleSuccess } = useRouteModal();
  const create = useCreateMarketingSend(workspaceSlug);
  const save = useCreateMarketingSavedAudience(workspaceSlug);
  const draft = useDraftMarketingSend(workspaceSlug);
  const [step, setStep] = useState<Step>("AUDIENCE");
  const at = STEPS.indexOf(step);

  const form = useForm<MarketingCustomSendFormData>({
    resolver: zodResolver(marketingCustomSendSchema),
    defaultValues: {
      match: "ALL",
      conditions: [{ field: "STAGE", operator: "IN", values: [] }],
      excludedCustomerIds: [],
      saveAudience: false,
      offer: "",
      text: "",
      tone: "FRIENDLY",
      mode: "AUTO",
      name: "",
    },
  });

  /** Ask the AI for a text; with a rewrite, it works on the current one. */
  const write = async (rewrite?: Rewrite) => {
    const { match, conditions, offer, text, tone } = form.getValues();
    const previous = text.trim();

    const body: MarketingSendDraftRequestDto = {
      ...audienceOf(match, conditions),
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

  const next = async () => {
    if (!(await form.trigger(STEP_FIELDS[step]))) return;
    const to = STEPS[at + 1];
    setStep(to);

    // Ecbot drafts the first text as Tin nhắn opens.
    if (to === "MESSAGE" && !form.getValues("text").trim()) void write();
  };

  const submit = form.handleSubmit(async (data) => {
    const audience = audienceOf(data.match, data.conditions);

    try {
      const send = await create.mutateAsync({
        ...audience,
        name: data.name,
        mode: data.mode,
        text: data.text,
        excludedCustomerIds: data.excludedCustomerIds,
      });

      if (data.saveAudience) {
        await save
          .mutateAsync({ ...audience, name: data.name })
          .catch(() =>
            toast.warning(t("marketing.custom.errors.saveAudience")),
          );
      }

      toast.success(t(`marketing.send.created.${data.mode}`));
      handleSuccess(`/${workspaceSlug}/${ROUTES.Marketing}/sends/${send.id}`);
    } catch (error) {
      toast.error(
        readApiError(error).message ?? t("marketing.send.errors.create"),
      );
    }
  });

  // Steps already done reopen; later ones wait for Tiếp tục.
  const reopen = (value: string) => {
    // SAFETY: the triggers are STEPS.
    const to = value as Step;

    if (STEPS.indexOf(to) < at) setStep(to);
  };

  const status = (of: Step): ProgressStatus => {
    const i = STEPS.indexOf(of);

    return i < at ? "completed" : i === at ? "in-progress" : "not-started";
  };

  const isLast = step === "DELIVERY";
  const mode = form.watch("mode");

  return (
    <RouteFocusModal.Form form={form}>
      <KeyboundForm
        onSubmit={isLast ? submit : () => void next()}
        className="flex h-full flex-col"
      >
        <ProgressTabs
          value={step}
          onValueChange={reopen}
          className="flex h-full flex-col overflow-hidden"
        >
          <RouteFocusModal.Header>
            <RouteFocusModal.Title asChild>
              <span className="sr-only">{t("marketing.custom.title")}</span>
            </RouteFocusModal.Title>
            <div className="-my-2 w-full min-w-0 border-l">
              <ProgressTabs.List>
                {STEPS.map((value) => (
                  <ProgressTabs.Trigger
                    key={value}
                    value={value}
                    status={status(value)}
                    className="max-w-[200px]"
                  >
                    {t(STEP_LABEL[value])}
                  </ProgressTabs.Trigger>
                ))}
              </ProgressTabs.List>
            </div>
          </RouteFocusModal.Header>

          <RouteFocusModal.Body className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-6 py-10">
            <ProgressTabs.Content
              value="AUDIENCE"
              className="flex w-full justify-center"
            >
              <CustomAudienceStep form={form} />
            </ProgressTabs.Content>
            <ProgressTabs.Content
              value="MESSAGE"
              className="flex w-full justify-center"
            >
              <CustomMessageStep
                form={form}
                drafting={draft.isPending}
                onWrite={write}
              />
            </ProgressTabs.Content>
            <ProgressTabs.Content
              value="DELIVERY"
              className="flex w-full justify-center"
            >
              <CustomDeliveryStep form={form} />
            </ProgressTabs.Content>
          </RouteFocusModal.Body>

          <RouteFocusModal.Footer>
            <div className="flex w-full items-center justify-end gap-x-2">
              {at > 0 && (
                <Button
                  size="small"
                  variant="secondary"
                  type="button"
                  onClick={() => setStep(STEPS[at - 1])}
                >
                  {t("actions.back")}
                </Button>
              )}
              {!isLast && (
                <RouteFocusModal.Close asChild>
                  <Button size="small" variant="secondary" type="button">
                    {t("actions.cancel")}
                  </Button>
                </RouteFocusModal.Close>
              )}
              {isLast ? (
                <Button
                  size="small"
                  type="submit"
                  isLoading={create.isPending || save.isPending}
                  disabled={draft.isPending}
                >
                  {t(`marketing.custom.submit.${mode}`)}
                </Button>
              ) : (
                <Button size="small" type="button" onClick={() => void next()}>
                  {t("actions.continued")}
                </Button>
              )}
            </div>
          </RouteFocusModal.Footer>
        </ProgressTabs>
      </KeyboundForm>
    </RouteFocusModal.Form>
  );
};
