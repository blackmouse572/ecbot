import { RouteFocusModal, useRouteModal } from "@/components/modals";
import { useKnowledgeGaps } from "@/hooks/api/knowledge-gaps";
import { Text } from "@medusajs/ui";
import { FormSkeleton } from "@repo/ui/common-components";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { KnowledgeGapStep } from "./components/knowledge-gap-step";

/**
 * "Bổ sung kiến thức", opened from "Cần bạn xử lý": the questions the bot
 * could not answer, one at a time, most asked first. Each answer joins the
 * agent's "Câu hỏi thường gặp" knowledge item. Opened from a chat's Dạy bot
 * card, it asks only that chat's questions.
 */
export function KnowledgeGaps() {
  const { t } = useTranslation();

  return (
    <RouteFocusModal>
      <RouteFocusModal.Title asChild>
        <span className="sr-only">{t("dashboard.knowledgeGaps.title")}</span>
      </RouteFocusModal.Title>
      <KnowledgeGapSteps />
    </RouteFocusModal>
  );
}

function KnowledgeGapSteps() {
  const { t } = useTranslation();
  const { handleSuccess } = useRouteModal();
  // Under a conversation route, `id` is the chat the questions came from.
  const { id: conversationId } = useParams();
  const { data, isLoading, isError } = useKnowledgeGaps(conversationId);
  // Handled in this sitting, so the counter stays "Câu 2 / 4" while the
  // list refetches without them.
  const [handled, setHandled] = useState<string[]>([]);

  const left = (data ?? []).filter((gap) => !handled.includes(gap.id));
  const gap = left[0];

  const onHandled = (gapId: string) => {
    if (left.length <= 1) {
      handleSuccess();

      return;
    }

    setHandled((ids) => [...ids, gapId]);
  };

  if (isLoading) {
    return (
      <>
        <RouteFocusModal.Header />
        <RouteFocusModal.Body className="p-6">
          <FormSkeleton label={t("general.loading")} />
        </RouteFocusModal.Body>
      </>
    );
  }

  if (!gap) {
    return (
      <>
        <RouteFocusModal.Header />
        <RouteFocusModal.Body className="flex flex-1 items-center justify-center">
          <Text
            size="small"
            className={isError ? "text-ui-fg-error" : "text-ui-fg-subtle"}
          >
            {t(
              isError
                ? "dashboard.knowledgeGaps.loadError"
                : "dashboard.knowledgeGaps.done",
            )}
          </Text>
        </RouteFocusModal.Body>
      </>
    );
  }

  return (
    <KnowledgeGapStep
      key={gap.id}
      gap={gap}
      step={handled.length + 1}
      total={handled.length + left.length}
      onHandled={onHandled}
    />
  );
}
