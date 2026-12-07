import { RouteFocusModal, useRouteModal } from "@/components/modals";
import {
  useCreateHttpTool,
  useTestInlineTool,
  type ToolTestResult,
} from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Button, ProgressTabs, toast } from "@medusajs/ui";
import type { ToolResponseDto } from "@repo/client";
import { useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { StepTrigger } from "@/routes/accounts/account-create/components/account-create-form/step-trigger";
import {
  HttpToolForm,
  type HttpToolFormHandle,
  type HttpToolStep,
} from "../components/http-tool-form";
import { toCreateHttpPayload } from "../components/http-tool-payload";
import type { HttpToolFormData } from "../components/http-tool-schema";

const FORM_ID = "create-http-tool";
const STEPS: HttpToolStep[] = ["about", "params", "test"];

/**
 * A new HTTP tool in three steps (R5): what it does and its address, what the
 * bot asks the customer for, then a test run before it is saved.
 */
const ToolNewHttpInner = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { handleSuccess } = useRouteModal();

  const { createHttpTool, isPending } = useCreateHttpTool(workspaceSlug);
  const { testTool } = useTestInlineTool(workspaceSlug);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [step, setStep] = useState<HttpToolStep>("about");
  const formRef = useRef<HttpToolFormHandle>(null);

  const handleSubmit = async (data: HttpToolFormData) => {
    setSubmitError(null);
    try {
      const payload = toCreateHttpPayload(data);
      const res = await createHttpTool(payload);
      const created = (res?.data as A)?.data as ToolResponseDto | undefined;
      toast.success(t("tools.create.success"));
      if (created?.id) {
        // Go straight to the edit drawer for the new tool.
        handleSuccess(`/${workspaceSlug}/tools/${created.id}`);
      } else {
        handleSuccess();
      }
    } catch (error) {
      console.error("Error creating HTTP tool:", error);
      const message =
        (error as A)?.body?.message ??
        (error as A)?.message ??
        t("tools.errors.createFailed");
      setSubmitError(message);
      toast.error(message);
    }
  };

  const handleTest = async (
    formData: HttpToolFormData,
    args: Record<string, unknown>,
  ): Promise<ToolTestResult> => {
    const payload = toCreateHttpPayload(formData);
    const res = await testTool({
      httpMethod: payload.httpMethod,
      httpUrl: payload.httpUrl,
      headers: payload.headers,
      auth: payload.auth,
      credential: payload.credential,
      timeoutMs: payload.timeoutMs,
      inputSchema: payload.inputSchema,
      args,
    } as Record<string, unknown>);
    return (res?.data as A)?.data as ToolTestResult;
  };

  const goNext = async () => {
    if (!(await formRef.current?.validateStep())) return;
    setStep(STEPS[STEPS.indexOf(step) + 1]);
  };
  const goBack = () => setStep(STEPS[STEPS.indexOf(step) - 1]);
  const status = (s: HttpToolStep) =>
    s === step
      ? "in-progress"
      : STEPS.indexOf(s) < STEPS.indexOf(step)
        ? "completed"
        : "not-started";

  return (
    <ProgressTabs
      value={step}
      onValueChange={(next) => {
        // Going back is free; going forward checks the steps in between.
        if (STEPS.indexOf(next as HttpToolStep) < STEPS.indexOf(step)) {
          setStep(next as HttpToolStep);
        }
      }}
      className="flex h-full flex-col overflow-hidden"
    >
      <Helmet>
        <title>{t("tools.create.title")} - Ecbot</title>
      </Helmet>
      <RouteFocusModal.Header>
        <RouteFocusModal.Title asChild>
          <span className="sr-only">{t("tools.create.title")}</span>
        </RouteFocusModal.Title>
        <RouteFocusModal.Description asChild>
          <span className="sr-only">{t("tools.create.subtitle")}</span>
        </RouteFocusModal.Description>
        <div className="-my-2 w-full min-w-0 border-l">
          <ProgressTabs.List>
            {STEPS.map((s, index) => (
              <StepTrigger key={s} value={s} status={status(s)}>
                {`${index + 1} · ${t(`tools.steps.${s}.title`)}`}
              </StepTrigger>
            ))}
          </ProgressTabs.List>
        </div>
      </RouteFocusModal.Header>
      <RouteFocusModal.Body className="flex flex-col items-center overflow-y-auto px-4 py-8 sm:p-16">
        <HttpToolForm
          id={FORM_ID}
          ref={formRef}
          step={step}
          onInvalidStep={setStep}
          hideActions
          defaultValues={{}}
          onSubmit={handleSubmit}
          onTest={handleTest}
          submitLabel={t("tools.actions.create")}
          isSubmitting={isPending}
          submitError={submitError}
        />
      </RouteFocusModal.Body>
      <RouteFocusModal.Footer>
        <div className="flex w-full items-center justify-between gap-x-2">
          <div>
            {step !== "about" && (
              <Button size="small" variant="transparent" onClick={goBack}>
                {t("actions.back")}
              </Button>
            )}
          </div>
          <div className="flex items-center gap-x-2">
            {step === "params" && (
              <Button
                size="small"
                variant="secondary"
                type="submit"
                form={FORM_ID}
                isLoading={isPending}
              >
                {t("tools.steps.createNow")}
              </Button>
            )}
            {/* Keyed apart: the click that moves to the test step would
                otherwise land on the same button, now a submit, and save. */}
            {step === "test" ? (
              <Button
                key="create"
                size="small"
                type="submit"
                form={FORM_ID}
                isLoading={isPending}
              >
                {t("tools.steps.create")}
              </Button>
            ) : (
              <Button key="next" size="small" type="button" onClick={goNext}>
                {t("actions.next")}
              </Button>
            )}
          </div>
        </div>
      </RouteFocusModal.Footer>
    </ProgressTabs>
  );
};

export const ToolNewHttp = () => {
  const { workspaceSlug } = useWorkspaceParams();
  return (
    <RouteFocusModal prev={`/${workspaceSlug}/tools`}>
      <ToolNewHttpInner />
    </RouteFocusModal>
  );
};
