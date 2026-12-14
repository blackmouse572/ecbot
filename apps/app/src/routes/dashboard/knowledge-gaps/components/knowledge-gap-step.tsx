import { TipTapEditor } from "@/components/common/tiptap-editor";
import { RouteFocusModal } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import { readApiError } from "@/libs/api-error";
import {
  useAnswerKnowledgeGap,
  useDismissKnowledgeGap,
  type KnowledgeGapResponseDto,
} from "@/hooks/api/knowledge-gaps";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Heading, Input, Text, toast } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import type { FC } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  knowledgeGapAnswerSchema,
  type KnowledgeGapAnswerFormData,
} from "../schemas";

interface KnowledgeGapStepProps {
  gap: KnowledgeGapResponseDto;
  step: number;
  total: number;
  /** The question is answered or skipped; show the next one. */
  onHandled: (gapId: string) => void;
}

/** One question: the owner writes the answer, or skips it for good. */
export const KnowledgeGapStep: FC<KnowledgeGapStepProps> = ({
  gap,
  step,
  total,
  onHandled,
}) => {
  const { t } = useTranslation();
  const answer = useAnswerKnowledgeGap();
  const dismiss = useDismissKnowledgeGap();
  const isPending = answer.isPending || dismiss.isPending;

  const form = useForm<KnowledgeGapAnswerFormData>({
    resolver: zodResolver(knowledgeGapAnswerSchema(t)),
    defaultValues: { answer: "" },
  });

  const onSubmit = form.handleSubmit(async (data) => {
    try {
      await answer.mutateAsync({ gap: gap.id, answer: data.answer });
      toast.success(t("dashboard.knowledgeGaps.saved"));
      onHandled(gap.id);
    } catch (error: unknown) {
      toast.error(
        readApiError(error).message ?? t("dashboard.knowledgeGaps.error"),
      );
    }
  });

  const onSkip = async () => {
    try {
      await dismiss.mutateAsync({ gap: gap.id });
      toast.success(t("dashboard.knowledgeGaps.dismissed"));
      onHandled(gap.id);
    } catch (error: unknown) {
      toast.error(
        readApiError(error).message ?? t("dashboard.knowledgeGaps.error"),
      );
    }
  };

  return (
    <RouteFocusModal.Form form={form}>
      <KeyboundForm onSubmit={onSubmit} className="flex h-full flex-col">
        <RouteFocusModal.Header>
          <div className="flex items-center justify-end">
            <Text size="small" className="text-ui-fg-subtle tabular-nums">
              {t("dashboard.knowledgeGaps.step", { current: step, total })}
            </Text>
          </div>
        </RouteFocusModal.Header>
        <RouteFocusModal.Body className="flex flex-1 flex-col items-center overflow-y-auto">
          <div className="flex w-full max-w-[720px] flex-col gap-y-6 px-6 py-10">
            <Heading>{t("dashboard.knowledgeGaps.title")}</Heading>
            <div className="flex flex-col gap-y-4">
              <div className="flex flex-col gap-y-2">
                <Text size="small" weight="plus" asChild>
                  <label htmlFor="knowledge-gap-question">
                    {t("dashboard.knowledgeGaps.question")}
                  </label>
                </Text>
                <Input
                  id="knowledge-gap-question"
                  value={gap.question}
                  readOnly
                />
              </div>
              <Form.Field
                control={form.control}
                name="answer"
                render={({ field }) => (
                  <Form.Item>
                    <Form.Label>
                      {t("dashboard.knowledgeGaps.answer")}
                    </Form.Label>
                    <Form.Control>
                      <TipTapEditor
                        value={field.value}
                        onChange={field.onChange}
                        className="w-full"
                      />
                    </Form.Control>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />
            </div>
          </div>
        </RouteFocusModal.Body>
        <RouteFocusModal.Footer>
          <div className="flex items-center justify-end gap-x-2">
            <RouteFocusModal.Close asChild>
              <Button size="small" variant="secondary" type="button">
                {t("actions.cancel")}
              </Button>
            </RouteFocusModal.Close>
            <Button
              size="small"
              variant="secondary"
              type="button"
              onClick={onSkip}
              disabled={isPending}
              isLoading={dismiss.isPending}
            >
              {t("actions.skip")}
            </Button>
            <Button
              size="small"
              type="submit"
              disabled={isPending}
              isLoading={answer.isPending}
            >
              {t("actions.saveAndContinue")}
            </Button>
          </div>
        </RouteFocusModal.Footer>
      </KeyboundForm>
    </RouteFocusModal.Form>
  );
};
