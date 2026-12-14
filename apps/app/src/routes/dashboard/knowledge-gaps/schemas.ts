import type { TFunction } from "i18next";
import { z } from "zod/v4";
import { KNOWLEDGE_GAP_ANSWER_MAX } from "./constants";

export const knowledgeGapAnswerSchema = (t: TFunction) =>
  z.object({
    answer: z
      .string()
      .trim()
      .min(1, t("dashboard.knowledgeGaps.answerRequired"))
      .max(
        KNOWLEDGE_GAP_ANSWER_MAX,
        t("dashboard.knowledgeGaps.answerTooLong", {
          max: KNOWLEDGE_GAP_ANSWER_MAX,
        }),
      ),
  });

export type KnowledgeGapAnswerFormData = z.infer<
  ReturnType<typeof knowledgeGapAnswerSchema>
>;
