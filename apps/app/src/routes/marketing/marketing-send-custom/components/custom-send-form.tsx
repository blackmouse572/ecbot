import { RouteFocusModal, useRouteModal } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import { useCreateMarketingSavedAudience } from "@/hooks/api/marketing-audiences";
import {
  useCreateMarketingSend,
  useDraftMarketingSend,
  type MarketingSendCreateRequestDto,
  type MarketingSendDraftRequestDto,
  type MarketingSendGetResponseDto,
} from "@/hooks/api/marketing-sends";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { ROUTES } from "@/routes/constants";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  InlineTip,
  ProgressTabs,
  toast,
  type ProgressStatus,
} from "@medusajs/ui";
import { useState, type FC } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { MARKETING_SEND_NAME_MAX } from "../../constants";
import {
  marketingCustomSendSchema,
  type MarketingCustomSendFormData,
} from "../../schemas";
import { copyNameOf } from "../../utils";
import { copyOf } from "../copy";
import { isPlainSend, newStep, toStepDtos } from "../steps";
import { audienceOf, messagesOf, withPick } from "../utils";
import { CustomAudienceStep } from "./custom-audience-step";
import { CustomDeliveryStep } from "./custom-delivery-step";
import { CustomMessageStep } from "./custom-message-step";

type Rewrite = NonNullable<MarketingSendDraftRequestDto["rewrite"]>;

const STEPS = ["AUDIENCE", "MESSAGE", "DELIVERY"] as const;

type Step = (typeof STEPS)[number];

/** What each step checks before the next one opens. */
const STEP_FIELDS: Record<Step, FieldPath<MarketingCustomSendFormData>[]> = {
  AUDIENCE: ["conditions", "excludedCustomerIds", "onlyCustomerIds"],
  MESSAGE: ["offer", "messages"],
  DELIVERY: ["mode", "steps", "stopOnOrder", "stopOnReply", "name"],
};

const STEP_LABEL: Record<Step, string> = {
  AUDIENCE: "marketing.custom.steps.audience",
  MESSAGE: "marketing.custom.steps.message",
  DELIVERY: "marketing.custom.steps.delivery",
};

type CustomSendFormProps = {
  /** Nhân bản: the send whose audience, messages and steps fill the form. */
  copy?: MarketingSendGetResponseDto;
};

/**
 * Tạo tuỳ chỉnh: the shop picks who to send to by conditions, Ecbot drafts
 * the message, and the shop sends once or for every new match.
 */
export const CustomSendForm: FC<CustomSendFormProps> = ({ copy }) => {
  const { t, i18n } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { handleSuccess } = useRouteModal();
  const create = useCreateMarketingSend(workspaceSlug);
  const save = useCreateMarketingSavedAudience(workspaceSlug);
  const draft = useDraftMarketingSend(workspaceSlug);
  const [step, setStep] = useState<Step>("AUDIENCE");
  // The Tin open on Tin nhắn, 0 for Tin 1.
  const [active, setActive] = useState(0);
  const at = STEPS.indexOf(step);

  const form = useForm<MarketingCustomSendFormData>({
    resolver: zodResolver(marketingCustomSendSchema),
    defaultValues: {
      match: "ALL",
      conditions: [{ field: "STAGE", operator: "IN", values: [] }],
      excludedCustomerIds: [],
      onlyCustomerIds: null,
      saveAudience: false,
      offer: "",
      messages: [{ text: "", buttons: [] }],
      tone: "FRIENDLY",
      mode: "AUTO",
      steps: [newStep("SEND")],
      stopOnOrder: true,
      stopOnReply: true,
      name: "",
      ...(copy &&
        copyOf(
          copy,
          copyNameOf(copy.name, (name) =>
            t("marketing.sends.duplicate.name", { name }),
          ),
        )),
    },
  });

  /**
   * Ask the AI for the open Tin's text; with a rewrite, it works on the
   * current one.
   */
  const write = async (rewrite?: Rewrite, index = active) => {
    const { match, conditions, offer, messages, tone } = form.getValues();
    const previous = messages[index]?.text.trim() ?? "";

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
      form.setValue(`messages.${index}.text`, result.text, {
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
    if (!(await form.trigger(STEP_FIELDS[step]))) {
      // Open the first Tin that is not ready, since only it shows why.
      if (step === "MESSAGE") {
        const first = form
          .getValues("messages")
          .findIndex((_, i) => form.getFieldState(`messages.${i}`).invalid);

        if (first >= 0) setActive(first);
      }

      return;
    }

    const to = STEPS[at + 1];
    setStep(to);

    // The offer names the send until the shop types a name.
    if (to === "DELIVERY" && !form.getValues("name").trim()) {
      form.setValue(
        "name",
        form.getValues("offer").trim().slice(0, MARKETING_SEND_NAME_MAX),
      );
    }

    // Ecbot drafts the first text as Tin nhắn opens.
    if (to === "MESSAGE" && !form.getValues("messages.0.text").trim()) {
      void write(undefined, 0);
    }
  };

  const submit = form.handleSubmit(async (data) => {
    const audience = audienceOf(data.match, data.conditions);

    try {
      const body: MarketingSendCreateRequestDto = {
        ...audience,
        name: data.name,
        mode: data.mode,
        ...messagesOf(data.messages),
        stopOnOrder: data.stopOnOrder,
        stopOnReply: data.stopOnReply,
        ...withPick(
          {},
          { excluded: data.excludedCustomerIds, only: data.onlyCustomerIds },
        ),
      };

      // Tin 1 alone, once, is what a send does with no steps.
      if (!isPlainSend(data.steps) || data.messages.length > 1) {
        body.steps = toStepDtos(data.steps);
      }

      const send = await create.mutateAsync(body);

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
            {copy && step === "AUDIENCE" && (
              <InlineTip
                label={t("marketing.sends.duplicate.tipLabel")}
                className="mb-8 w-full max-w-[1040px]"
              >
                {t("marketing.sends.duplicate.tip", { name: copy.name })}
              </InlineTip>
            )}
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
                active={active}
                onActiveChange={setActive}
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
                  // Its own key: reusing Tiếp tục's button would let the
                  // click that opens this step also submit the form.
                  key="submit"
                  size="small"
                  type="submit"
                  isLoading={create.isPending || save.isPending}
                  disabled={draft.isPending}
                >
                  {t(`marketing.custom.submit.${mode}`)}
                </Button>
              ) : (
                <Button
                  key="next"
                  size="small"
                  type="button"
                  // Not while Ecbot writes: the empty Tin would read as missing.
                  disabled={draft.isPending}
                  onClick={() => void next()}
                >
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
