import { getBusinessType } from "@repo/agent-blueprint";
import {
  Message,
  MessageContent,
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnaireSkip,
} from "@repo/ui/common-components";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { USES_CHOICES, USES_NONE } from "../constants";
import type { AgentBuilderController } from "../use-agent-builder";

/**
 * Asked before the suggestions: what the shop manages orders, stock or
 * appointments with, so the suggested tools are ones it can use. Personal
 * assistants are not asked. The answer stays in the thread.
 */
export function UsesTurn({ state, dispatch }: AgentBuilderController) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string[]>([]);
  const [other, setOther] = useState("");
  const personal = state.profile
    ? getBusinessType(state.profile.businessType).personal
    : false;

  useEffect(() => {
    if (personal && state.uses === null) dispatch({ type: "uses", uses: "" });
  }, [personal, state.uses, dispatch]);

  if (!state.profile || personal) return null;

  const submit = () => {
    const named = [...picked.filter((p) => p !== USES_NONE), other.trim()];
    dispatch({ type: "uses", uses: named.filter(Boolean).join(", ") });
  };

  return (
    <div className="flex flex-col gap-4">
      <Message from="assistant">
        <MessageContent>{t("skillRecommendations.usesAsk")}</MessageContent>
      </Message>
      {state.uses === null ? (
        <Message from="user" variant="outline" className="w-full">
          <MessageContent className="w-full max-w-full">
            <Questionnaire onSubmit={submit}>
              <QuestionnaireItem
                name="uses"
                value={picked}
                onValueChange={(v) => setPicked(v as string[])}
                multiple
              >
                <QuestionnaireChoices>
                  {USES_CHOICES.map((choice) => (
                    <QuestionnaireChoice
                      key={choice}
                      value={choice}
                      label={
                        choice === USES_NONE
                          ? t("skillRecommendations.usesNone")
                          : choice
                      }
                    />
                  ))}
                </QuestionnaireChoices>
              </QuestionnaireItem>
              <QuestionnaireItem
                name="usesOther"
                value={other}
                onValueChange={(v) => setOther(v as string)}
              >
                <QuestionnaireInput
                  aria-label={t("skillRecommendations.usesOther")}
                  placeholder={t("skillRecommendations.usesOther")}
                  maxLength={200}
                />
              </QuestionnaireItem>
              <QuestionnaireActions>
                <QuestionnaireSkip
                  onClick={() => dispatch({ type: "uses", uses: "" })}
                >
                  {t("actions.skip")}
                </QuestionnaireSkip>
                <QuestionnaireNext>{t("actions.next")}</QuestionnaireNext>
              </QuestionnaireActions>
            </Questionnaire>
          </MessageContent>
        </Message>
      ) : (
        <Message from="user">
          <MessageContent>
            {state.uses
              ? t("skillRecommendations.usesAnswer", { list: state.uses })
              : t("skillRecommendations.usesAnswerNone")}
          </MessageContent>
        </Message>
      )}
    </div>
  );
}
