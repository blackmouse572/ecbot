import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { SkillRecommendations } from "@/routes/chatbot/components/skill-recommendations/skill-recommendations";
import { useSkillRecommendations } from "@/routes/chatbot/components/skill-recommendations/use-skill-recommendations";
import { Skeleton } from "@medusajs/ui";
import { Message, MessageContent } from "@repo/ui/common-components";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import type { AgentBuilderController } from "../use-agent-builder";

/**
 * Asked right before the ask to activate: the skills suggested for the jobs
 * the owner picked, and the tools the AI picked from what the shop uses. Passes on by itself when there is nothing to
 * suggest. The answer stays in the thread.
 */
export function RecommendationsTurn({
  state,
  dispatch,
}: AgentBuilderController) {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const chatbotId = state.chatbotId ?? "";
  const shop = { uses: state.uses ?? "", description: state.describeText };
  const { skills, tools, isLoading, isError } = useSkillRecommendations(
    workspaceSlug,
    chatbotId,
    state.profile,
    shop,
  );
  const nothing = !isLoading && (isError || (!skills.length && !tools.length));

  useEffect(() => {
    if (nothing && state.recommended === null)
      dispatch({ type: "recommended", added: -1 });
  }, [nothing, state.recommended, dispatch]);

  if (!state.profile || state.recommended === -1) return null;
  if (state.recommended === null && nothing) return null;

  return (
    <div className="flex flex-col gap-4">
      <Message from="assistant">
        <MessageContent className="flex w-full max-w-[520px] flex-col items-start gap-3">
          {t("skillRecommendations.intro")}
          {state.recommended === null && isLoading && (
            <Skeleton className="h-24 w-full rounded-lg" />
          )}
          {state.recommended === null && !isLoading && (
            <SkillRecommendations
              workspace={workspaceSlug}
              chatbotId={chatbotId}
              profile={state.profile}
              skippable
              shop={shop}
              onDone={(added) => dispatch({ type: "recommended", added })}
            />
          )}
        </MessageContent>
      </Message>
      {state.recommended !== null && (
        <Message from="user">
          <MessageContent>
            {state.recommended > 0
              ? t("skillRecommendations.answerAdded", {
                  count: state.recommended,
                })
              : t("skillRecommendations.answerSkipped")}
          </MessageContent>
        </Message>
      )}
    </div>
  );
}
