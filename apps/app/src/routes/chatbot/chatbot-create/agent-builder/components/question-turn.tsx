import {
  confidenceLevel,
  getBusinessType,
  readAnswer,
  type AgentProfile,
  type AgentSuggestion,
  type Question,
} from "@repo/agent-blueprint";
import { Badge, Text, clx } from "@medusajs/ui";
import { ENTER_LIFT_180 } from "@/libs/motion";
import {
  Message,
  MessageContent,
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireTitle,
} from "@repo/ui/common-components";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { minutesLeft, type LinkedAccountRef } from "../builder-state";
import { businessTypeIcon } from "./business-type-icon";
import { ChannelConnect } from "./channel-connect";
import { CustomAddressEditor } from "./custom-address-editor";
import { CustomCollectEditor } from "./custom-collect-editor";
import { channelIcon } from "./channel-icon";
import { OpeningHoursTurn } from "./opening-hours-turn";

type Props = {
  question: Question;
  profile: AgentProfile;
  suggestion: AgentSuggestion | null;
  position: { current: number; total: number };
  onAnswer: (value: unknown) => void;
  onSkip: () => void;
  /** Only used by the channels question, which connects real channels
   * instead of picking from a checkbox list (wireframe delta section 3). */
  chatbotId: string | null;
  linkedAccounts: LinkedAccountRef[];
  onAccountsLinked: (accounts: LinkedAccountRef[]) => void;
  onAccountsUnlinked: (ids: string[]) => void;
};

// The "Other" choice of the collect and address style steps: picking it shows
// the owner's own input.
const OTHER = "__other__";
const HAS_OTHER = new Set(["collect", "addressStyle"]);

const BOOLEAN_CHOICES = [
  { value: "yes", labelKey: "agentBuilder.ui.yes" },
  { value: "no", labelKey: "agentBuilder.ui.no" },
];

// New turns flow in one message at a time: the assistant ask, then the card.
const ASK_ENTER = clx(ENTER_LIFT_180, "[transition-delay:40ms]");
const CARD_ENTER = clx(ENTER_LIFT_180, "[transition-delay:80ms]");

function toFormValue(question: Question, raw: unknown): string | string[] {
  if (question.id === "collect") {
    const values = (raw as string[] | undefined) ?? [];
    const hasCustom = values.some(
      (v) => !question.choices?.some((c) => c.value === v),
    );
    return hasCustom ? [...values, OTHER] : values;
  }
  // A custom address style is read back as its words, not an id (#157).
  if (question.id === "addressStyle" && typeof raw === "object" && raw)
    return OTHER;
  if (question.kind === "multi") return (raw as string[] | undefined) ?? [];
  if (question.kind === "boolean") return raw ? "yes" : "no";
  return String(raw ?? "");
}

function fromFormValue(question: Question, value: string | string[]): unknown {
  // Without "Other" ticked, only the fixed fields count.
  if (question.id === "collect") {
    const values = value as string[];
    const other = values.includes(OTHER);
    return values.filter(
      (v) =>
        v !== OTHER && (other || question.choices?.some((c) => c.value === v)),
    );
  }
  if (question.kind === "boolean") return value === "yes";
  if (question.kind === "text") return (value as string).trim();
  return value;
}

function badgeFor(
  question: Question,
  suggestion: AgentSuggestion | null,
): "auto" | "check" | null {
  if (!suggestion) return null;
  const scored =
    question.id === "businessType"
      ? suggestion.businessType
      : question.id === "personality"
        ? suggestion.personality
        : question.id === "formality"
          ? suggestion.formality
          : null;
  if (scored) {
    const level = confidenceLevel(scored.confidence);
    return level === "none" ? null : level;
  }
  return question.id === "goals" || question.id === "rules" ? "check" : null;
}

function choiceIcon(question: Question, value: string) {
  if (question.id === "businessType") return businessTypeIcon(value);
  if (question.id === "channels") return channelIcon(value);
  return undefined;
}

/**
 * A question "turn": the friendly assistant ask on the left, then the user's
 * answer card on the right with a lead-in ("My business type is:") and the
 * Questionnaire item (wireframe delta section 2, replaces QuestionMessage).
 */
export function QuestionTurn({
  question,
  profile,
  suggestion,
  position,
  onAnswer,
  onSkip,
  chatbotId,
  linkedAccounts,
  onAccountsLinked,
  onAccountsUnlinked,
}: Props) {
  const { t } = useTranslation();
  const [value, setValue] = useState(() =>
    toFormValue(question, readAnswer(profile, question.path)),
  );
  const [addressWords, setAddressWords] = useState(
    () => profile.customAddressStyle ?? { self: "", customer: "" },
  );
  const [addressMissing, setAddressMissing] = useState(false);
  const reduceMotion = useReducedMotion();
  const customAddress = question.id === "addressStyle" && value === OTHER;
  const submit = () => {
    if (!customAddress) return onAnswer(fromFormValue(question, value));
    const words = {
      self: addressWords.self.trim(),
      customer: addressWords.customer.trim(),
    };
    if (!words.self || !words.customer) return setAddressMissing(true);
    onAnswer(words);
  };
  const badge = badgeFor(question, suggestion);
  const choices =
    question.kind === "boolean" ? BOOLEAN_CHOICES : (question.choices ?? []);
  // The collect answer also carries the owner's own labels after the fixed ids.
  const isChoice = (v: string) => choices.some((c) => c.value === v);
  const choiceFor = (label: string) => {
    const typed = label.trim().toLowerCase();
    return choices.find(
      (c) => c.value === typed || t(c.labelKey).toLowerCase() === typed,
    )?.value;
  };
  const otherTicked =
    question.id === "collect" && (value as string[]).includes(OTHER);
  const customLabels =
    question.id === "collect"
      ? (value as string[]).filter((v) => !isChoice(v) && v !== OTHER)
      : [];
  // The greeting example reuses the names given so far, or the type's examples.
  const placeholderNames = {
    agentName:
      profile.agentName.trim() ||
      t("agentBuilder.questions.agentName.placeholder"),
    businessName:
      profile.businessName.trim() ||
      t(
        getBusinessType(profile.businessType).personal
          ? "agentBuilder.examples.ownerName"
          : `agentBuilder.examples.${profile.businessType}.businessName`,
      ),
  };

  if (question.kind === "hours") {
    return (
      <div className={clx("flex flex-col gap-4", ASK_ENTER)}>
        <OpeningHoursTurn
          question={question}
          profile={profile}
          position={position}
          onAnswer={onAnswer}
          onSkip={onSkip}
        />
      </div>
    );
  }

  if (question.id === "channels" && chatbotId) {
    return (
      <>
        <Message from="assistant" className={ASK_ENTER}>
          <MessageContent>{t(question.askKey)}</MessageContent>
        </Message>
        <Message
          from="user"
          variant="outline"
          className={clx("w-full", CARD_ENTER)}
        >
          <MessageContent className="w-full max-w-full">
            <Text size="small" weight="plus" className="mb-2 block">
              {t(question.leadKey)}
            </Text>
            <ChannelConnect
              chatbotId={chatbotId}
              agentName={profile.agentName}
              channels={
                (readAnswer(profile, question.path) as string[] | undefined) ??
                []
              }
              linkedAccounts={linkedAccounts}
              onAccountsLinked={onAccountsLinked}
              onAccountsUnlinked={onAccountsUnlinked}
              onAnswer={(channels) => onAnswer(channels)}
            />
          </MessageContent>
        </Message>
      </>
    );
  }

  return (
    <>
      <Message from="assistant" className={ASK_ENTER}>
        <MessageContent>{t(question.askKey)}</MessageContent>
      </Message>
      <Message
        from="user"
        variant="outline"
        className={clx("w-full", CARD_ENTER)}
      >
        <MessageContent className="w-full max-w-full">
          <Questionnaire onSubmit={submit}>
            <div className="flex items-center gap-2">
              <Text size="small" weight="plus">
                {t(question.leadKey)}
              </Text>
              {badge && (
                <Badge
                  size="2xsmall"
                  color={badge === "auto" ? "green" : "orange"}
                >
                  {t(`agentBuilder.ui.${badge}`)}
                </Badge>
              )}
            </div>
            <QuestionnaireItem
              name={question.id}
              value={value}
              onValueChange={setValue}
              multiple={question.kind === "multi"}
              required={question.required}
              max={question.max}
            >
              <QuestionnaireTitle className="sr-only">
                {t(question.titleKey)}
              </QuestionnaireTitle>
              {question.descriptionKey && (
                <QuestionnaireDescription>
                  {t(question.descriptionKey)}
                </QuestionnaireDescription>
              )}
              {question.kind === "text" ? (
                <QuestionnaireInput
                  aria-label={t(question.titleKey)}
                  placeholder={
                    question.placeholderKey
                      ? t(question.placeholderKey, placeholderNames)
                      : undefined
                  }
                  multiline={question.multiline}
                  maxLength={question.multiline ? 1000 : 120}
                />
              ) : (
                <QuestionnaireChoices shortcuts="numbers">
                  {choices.map((c) => (
                    <QuestionnaireChoice
                      key={c.value}
                      value={c.value}
                      label={t(c.labelKey)}
                      icon={choiceIcon(question, c.value)}
                    />
                  ))}
                  {HAS_OTHER.has(question.id) && (
                    <QuestionnaireChoice
                      value={OTHER}
                      label={t("agentBuilder.ui.customCollectOther")}
                    />
                  )}
                </QuestionnaireChoices>
              )}
              <AnimatePresence initial={false}>
                {otherTicked && (
                  <motion.div
                    key="collect-other"
                    initial={
                      reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }
                    }
                    animate={
                      reduceMotion
                        ? { opacity: 1 }
                        : { height: "auto", opacity: 1 }
                    }
                    exit={
                      reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }
                    }
                    transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="pt-1">
                      <CustomCollectEditor
                        labels={customLabels}
                        onChange={(labels) => {
                          // A label that names a fixed field ticks that field instead.
                          const ticked = labels
                            .map(choiceFor)
                            .filter((c): c is string => !!c);
                          const ids = [
                            ...(value as string[]).filter(isChoice),
                            ...ticked.filter(
                              (c) => !(value as string[]).includes(c),
                            ),
                          ];
                          setValue([
                            ...ids,
                            OTHER,
                            ...labels.filter((l) => !choiceFor(l)),
                          ]);
                        }}
                      />
                    </div>
                  </motion.div>
                )}
                {customAddress && (
                  <motion.div
                    key="custom-address"
                    initial={
                      reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }
                    }
                    animate={
                      reduceMotion
                        ? { opacity: 1 }
                        : { height: "auto", opacity: 1 }
                    }
                    exit={
                      reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }
                    }
                    transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="pt-1">
                      <CustomAddressEditor
                        words={addressWords}
                        onChange={(words) => {
                          setAddressWords(words);
                          setAddressMissing(false);
                        }}
                        showMissing={addressMissing}
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <QuestionnaireError>
                {t("agentBuilder.ui.required")}
              </QuestionnaireError>
            </QuestionnaireItem>
            <QuestionnaireProgress
              current={position.current}
              total={position.total}
              render={(p) =>
                t("agentBuilder.ui.progress", { ...p, minutes: minutesLeft(p) })
              }
            />
            {/* #151: the draft (and the test panel) comes after agentName. */}
            {!chatbotId && (
              <Text size="xsmall" className="text-ui-fg-muted">
                {t("agentBuilder.ui.testEarlyHint")}
              </Text>
            )}
            <QuestionnaireActions>
              {!question.required && (
                <QuestionnaireSkip onClick={onSkip}>
                  {t("actions.skip")}
                </QuestionnaireSkip>
              )}
              <QuestionnaireNext>{t("actions.next")}</QuestionnaireNext>
            </QuestionnaireActions>
          </Questionnaire>
        </MessageContent>
      </Message>
    </>
  );
}
