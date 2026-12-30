import { useTrackOnce } from "@/analytics/use-track-once";
import { ENTER_LIFT_180 } from "@/libs/motion";
import type { AgentProfile, Question } from "@repo/agent-blueprint";
import { Button, clx, usePrompt } from "@medusajs/ui";
import {
  Marker,
  MarkerContent,
  Message,
  MessageContent,
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerViewport,
} from "@repo/ui/common-components";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Fragment, useEffect, useRef } from "react";
import { ConnectChannelButton } from "@/components/channel-connect/connect-channel-button";
import { useTranslation } from "react-i18next";
import {
  activationAnchor,
  asksActivation,
  awaitsActivation,
  awaitsRecommendations,
  awaitsUses,
  currentStep,
  isComplete,
  isDraftReady,
  questionGroups,
  usesCatalogOrder,
  steps,
} from "../builder-state";
import type { AgentBuilderController } from "../use-agent-builder";
import { ActivationAsk } from "./activation-ask";
import { AnswerMessage } from "./answer-message";
import { ChannelsAnswer } from "./channels-answer";
import { DraftCreatedAlert } from "./draft-created-alert";
import { LearnedActivateBar } from "./learned-activate-bar";
import { LearnedSheet } from "./learned-sheet";
import { StartScreen } from "./start-screen";
import { QuestionTurn } from "./question-turn";
import { RecommendationsTurn } from "./recommendations-turn";
import { UsesTurn } from "./uses-turn";
import { ViewAgentButton } from "./view-agent-button";

export function BuilderThread(builder: AgentBuilderController) {
  const { t } = useTranslation();
  const { state, dispatch } = builder;
  const reduceMotion = useReducedMotion();
  const prompt = usePrompt();

  const profile = state.profile;
  // Only an answer submitted after mount animates; hydrated answers stay put.
  const hydrated = useRef(false);
  useEffect(() => {
    hydrated.current = true;
  }, []);
  const latestAnswered = state.answered[state.answered.length - 1];
  const open = currentStep(state);
  // A new agent asks channels in its own group; the group check also keeps
  // the step typed as an onboarding step, which has no "activate".
  const viewedStep = asksActivation(state)
    ? "activation"
    : open?.question.id === "channels" || open?.group.id === "activate"
      ? "channels"
      : open?.group.id;
  useTrackOnce(
    viewedStep ? "onboarding_step_viewed" : null,
    { step: viewedStep ?? "identity" },
    viewedStep ?? "",
  );

  // Wireframe delta section 1: step 0 is a centered hero, not part of the
  // thread, while there is no profile yet.
  const renderThread = (profile: AgentProfile) => {
    // A new type resets the answers that depend on it, and autosave sends that
    // to a live bot at once, so the owner confirms first.
    const answer = async (question: Question, value: unknown) => {
      const changesLiveType =
        state.finished &&
        question.id === "businessType" &&
        value !== profile.businessType;
      if (changesLiveType) {
        const confirmed = await prompt({
          title: t("agentBuilder.ui.changeTypeTitle"),
          description: t("agentBuilder.ui.changeTypeDescription"),
          confirmText: t("agentBuilder.ui.changeTypeConfirm"),
          cancelText: t("actions.cancel"),
        });
        if (!confirmed) return;
      }
      dispatch({ type: "answer", question, value });
    };

    const catalogOrder = usesCatalogOrder(state);
    const all = steps(profile, catalogOrder, state);
    const current = currentStep(state);
    const complete = isComplete(state);
    const asking = asksActivation(state);
    const waiting = awaitsActivation(state);
    // Answers the description gave further down (#256) show when the thread
    // reaches them, not piled up below the open question. Editing shows all.
    const currentIndex =
      current && !state.editing
        ? all.findIndex((s) => s.question.id === current.question.id)
        : -1;
    const answeredAhead = (id: string) =>
      currentIndex >= 0 &&
      all.findIndex((s) => s.question.id === id) > currentIndex;
    const anchor = activationAnchor(profile, state);

    // L4: shown right after the name answer, or at the top when the name
    // came first (typed on the learn picker) and its answer shows later.
    // A restart keeps the draft's id but not its name: only a name answered
    // in this start makes the agent.
    const nameAhead = answeredAhead("agentName");
    const draftAlert = state.chatbotId &&
      state.source !== "hydrate" &&
      isDraftReady(state) && (
        <DraftCreatedAlert
          chatbotId={state.chatbotId}
          agentName={profile.agentName}
          left={
            all.filter((s) => !state.answered.includes(s.question.id)).length
          }
        />
      );

    const renderTurn = (question: Question, inline = false) => (
      <QuestionTurn
        key={`${question.id}:${state.editing ?? ""}`}
        question={question}
        profile={profile}
        suggestion={state.suggestion}
        position={{
          // Answers the description gave count as done (#256).
          current: state.editing
            ? all.findIndex((s) => s.question.id === question.id) + 1
            : all.filter((s) => state.answered.includes(s.question.id)).length +
              1,
          total: all.length,
        }}
        onAnswer={(value) => answer(question, value)}
        onSkip={() => dispatch({ type: "skip", question })}
        chatbotId={state.chatbotId}
        linkedAccounts={state.linkedAccounts}
        onAccountsLinked={(accounts) =>
          dispatch({ type: "accountsLinked", accounts })
        }
        onAccountsUnlinked={(ids) =>
          dispatch({ type: "accountsUnlinked", ids })
        }
        inline={inline}
      />
    );
    const learnSheet = state.source === "learn";

    // Section E (kept by the wireframe delta): step 0's answer, once a
    // description or template was chosen.
    const step0Answer =
      state.source === "template"
        ? t("agentBuilder.ui.templateAnswer", {
            name: t(`agentBuilder.types.${profile.businessType}`),
          })
        : state.source === "describe"
          ? (state.describeText ?? "")
          : state.source === "learn"
            ? t("agentBuilder.learn.answer", { names: state.describeText })
            : null; // hydrate: no original step-0 choice to redisplay.

    // Section F.4: plays once when the agent becomes active.
    const finishedMessage = (
      <motion.div
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={
          reduceMotion
            ? { duration: 0.2, ease: [0.23, 1, 0.32, 1] }
            : { type: "spring", duration: 0.5, bounce: 0.2 }
        }
        style={{ transformOrigin: "left bottom" }}
      >
        <Message from="assistant">
          <MessageContent className="flex flex-col items-start gap-3">
            {t("agentBuilder.ui.finished")}
            <div className="flex flex-wrap gap-2">
              {state.chatbotId && (
                <ViewAgentButton chatbotId={state.chatbotId} />
              )}
              {state.linkedAccounts.length === 0 && <ConnectChannelButton />}
            </div>
          </MessageContent>
        </Message>
      </motion.div>
    );

    const activationItem = (
      <MessageScrollerItem
        messageId="activation"
        scrollAnchor={waiting}
        className={clx(
          "flex flex-col gap-4",
          ENTER_LIFT_180,
          "[transition-delay:40ms]",
        )}
      >
        <UsesTurn {...builder} />
        {!awaitsUses(state) && <RecommendationsTurn {...builder} />}
        {!awaitsRecommendations(state) && <ActivationAsk {...builder} />}
        {state.finished && !state.activateLater && finishedMessage}
      </MessageScrollerItem>
    );

    // L4: a learned draft is one sheet of what the agent knows; the open
    // question waits inline in its section.
    const sheet = learnSheet && (
      <LearnedSheet
        profile={profile}
        groups={questionGroups(profile, catalogOrder, state)}
        known={(q) =>
          state.answered.includes(q.id) && q.id !== current?.question.id
        }
        // The waiting ask hides no row the owner opened to change.
        current={waiting && !state.editing ? null : (current?.question ?? null)}
        editing={!!state.editing}
        renderCurrent={(question) => (
          <MessageScrollerItem messageId={question.id} scrollAnchor>
            {renderTurn(question, true)}
          </MessageScrollerItem>
        )}
        learnSources={state.learnSources}
        subtitle={step0Answer ?? ""}
        left={all.filter((s) => !state.answered.includes(s.question.id)).length}
        alert={draftAlert}
        summaryFor={(q) =>
          q.id === "channels" && state.linkedAccounts.length
            ? state.linkedAccounts.map((a) => a.name).join(", ")
            : null
        }
        onEdit={(questionId) => dispatch({ type: "edit", questionId })}
      />
    );

    // The end-of-thread ask takes over once every question is answered.
    const activateBar = learnSheet &&
      state.chatbotId &&
      !state.finished &&
      !asking && (
        <LearnedActivateBar
          linkedAccounts={state.linkedAccounts}
          onActivate={builder.finish}
          activating={builder.finishing}
        />
      );

    return (
      <div className="flex h-full flex-col">
        <MessageScroller className="min-h-0 flex-1">
          <MessageScrollerViewport>
            <MessageScrollerContent className="mx-auto flex w-full max-w-[680px] flex-col gap-4 p-4 pb-24 md:p-8">
              {!learnSheet && step0Answer !== null && (
                <div className="flex flex-col gap-4">
                  <Message from="assistant">
                    <MessageContent>
                      {t(
                        state.source === "learn"
                          ? "agentBuilder.learn.pickTitle"
                          : "agentBuilder.ui.heroSubtitle",
                      )}
                    </MessageContent>
                  </Message>
                  <Message from="user">
                    {/* Once activated, restarting would overwrite the live bot,
                    so the step-0 answer is read-only. */}
                    {state.finished ? (
                      <MessageContent>{step0Answer}</MessageContent>
                    ) : (
                      <MessageContent
                        render={
                          <button
                            type="button"
                            onClick={() => dispatch({ type: "restart" })}
                            title={t("actions.edit")}
                            className="text-left"
                          />
                        }
                      >
                        {step0Answer}
                      </MessageContent>
                    )}
                  </Message>
                </div>
              )}

              {sheet}
              {learnSheet && asking && activationItem}
              {!learnSheet && nameAhead && draftAlert}

              {state.source === "describe" && (
                <Message from="assistant">
                  <MessageContent>
                    {t(
                      state.understood
                        ? "agentBuilder.ui.suggested"
                        : "agentBuilder.ui.suggestFailed",
                    )}
                  </MessageContent>
                </Message>
              )}

              {!learnSheet &&
                questionGroups(profile, catalogOrder, state).map((group) => {
                  const visible = group.questions.filter(
                    (q) =>
                      (state.answered.includes(q.id) && !answeredAhead(q.id)) ||
                      (!waiting && q.id === current?.question.id),
                  );
                  if (!visible.length) return null;
                  return (
                    <div key={group.id} className="flex flex-col gap-4">
                      <Marker variant="separator">
                        <MarkerContent>{t(group.titleKey)}</MarkerContent>
                      </Marker>
                      {visible.map((question) => {
                        const animateAnswer =
                          hydrated.current && question.id === latestAnswered;
                        return (
                          <Fragment key={question.id}>
                            {question.id === current?.question.id ? (
                              <MessageScrollerItem
                                messageId={question.id}
                                scrollAnchor
                                className="flex flex-col gap-4"
                              >
                                {renderTurn(question)}
                              </MessageScrollerItem>
                            ) : (
                              // Section D: the question asked, then the answer given.
                              <div className="flex flex-col gap-4">
                                <Message from="assistant">
                                  <MessageContent>
                                    {t(question.askKey)}
                                  </MessageContent>
                                </Message>
                                {question.id === "channels" &&
                                state.chatbotId ? (
                                  <ChannelsAnswer
                                    question={question}
                                    linkedAccounts={state.linkedAccounts}
                                    channels={profile.channels}
                                    className={
                                      animateAnswer
                                        ? clx(
                                            ENTER_LIFT_180,
                                            "[transition-delay:0ms]",
                                          )
                                        : undefined
                                    }
                                    onEdit={() =>
                                      dispatch({
                                        type: "edit",
                                        questionId: question.id,
                                      })
                                    }
                                  />
                                ) : (
                                  <AnswerMessage
                                    question={question}
                                    profile={profile}
                                    source={state.learnSources[question.id]}
                                    className={
                                      animateAnswer
                                        ? clx(
                                            ENTER_LIFT_180,
                                            "[transition-delay:0ms]",
                                          )
                                        : undefined
                                    }
                                    onEdit={() =>
                                      dispatch({
                                        type: "edit",
                                        questionId: question.id,
                                      })
                                    }
                                  />
                                )}
                              </div>
                            )}
                            {/* L4: the draft is made once it has a name, right
                        after that answer; the rest can wait (Để sau). */}
                            {question.id === "agentName" &&
                              !nameAhead &&
                              draftAlert}
                            {question.id === anchor && asking && activationItem}
                          </Fragment>
                        );
                      })}
                    </div>
                  );
                })}

              {builder.saveError && (
                <Marker className="text-ui-fg-error">
                  <MarkerContent>
                    {t("agentBuilder.ui.saveFailed")}
                  </MarkerContent>
                </Marker>
              )}

              {complete && !state.finished && !waiting && (
                <Message from="assistant">
                  <MessageContent className="flex flex-col items-start gap-3">
                    {t("agentBuilder.ui.done")}
                    <Button
                      size="small"
                      onClick={builder.finish}
                      isLoading={builder.finishing}
                      disabled={!state.chatbotId}
                    >
                      {t("agentBuilder.ui.finish")}
                    </Button>
                  </MessageContent>
                </Message>
              )}
              {/* Activated from the ask above shows its message there. */}
              {state.finished &&
                (!asking || state.activateLater) &&
                finishedMessage}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
        {activateBar}
      </div>
    );
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {!profile ? (
        <motion.div
          key="hero"
          className="h-full"
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.99 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={
            reduceMotion
              ? {
                  opacity: 0,
                  transition: { duration: 0.12, ease: [0.23, 1, 0.32, 1] },
                }
              : {
                  opacity: 0,
                  scale: 0.99,
                  transition: { duration: 0.12, ease: [0.23, 1, 0.32, 1] },
                }
          }
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
        >
          <StartScreen builder={builder} />
        </motion.div>
      ) : (
        <motion.div
          key="thread"
          className="h-full"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{
            opacity: 0,
            transition: { duration: 0.12, ease: [0.23, 1, 0.32, 1] },
          }}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
        >
          {renderThread(profile)}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
