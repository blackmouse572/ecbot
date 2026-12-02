import type {
  MarketingButtonResponseDto,
  MarketingSendGetResponseDto,
  MarketingStepResponseDto,
} from "@/hooks/api/marketing-sends";
import { MARKETING_SEND_NAME_MAX } from "../constants";
import type {
  MarketingButtonFormData,
  MarketingCustomSendFormData,
} from "../schemas";
import { newStep, withMessageAdded, type StepFormData } from "./steps";

type Copy = Pick<
  MarketingCustomSendFormData,
  | "match"
  | "conditions"
  | "messages"
  | "mode"
  | "steps"
  | "stopOnOrder"
  | "stopOnReply"
  | "name"
>;

const buttonsOf = (
  buttons: MarketingButtonResponseDto[] = [],
): MarketingButtonFormData[] =>
  buttons.map(({ label, url, reply }) =>
    url !== undefined
      ? { label, kind: "URL", value: url }
      : { label, kind: "REPLY", value: reply ?? "" },
  );

/** The steps with a fresh key on each card, branches included. */
const keyed = (steps: MarketingStepResponseDto[]): StepFormData[] =>
  steps.map(({ yes, no, ...step }) => ({
    ...step,
    key: crypto.randomUUID(),
    ...(step.type === "IF_REPLIED"
      ? { yes: keyed(yes ?? []), no: keyed(no ?? []) }
      : {}),
  }));

/**
 * Nhân bản: the form filled from a send, without the customers the shop
 * unticked, since the conditions are counted again today.
 */
export const copyOf = (
  send: MarketingSendGetResponseDto,
  name: string,
): Copy => ({
  match: send.match ?? "ALL",
  conditions: (send.conditions ?? []).map((c) => ({
    ...c,
    values: c.values ?? [],
  })),
  messages: [
    { text: send.text, buttons: buttonsOf(send.buttons) },
    ...send.followUps.map((m) => ({
      text: m.text,
      buttons: buttonsOf(m.buttons),
    })),
  ],
  mode: send.mode,
  // No steps: Tin 1 once, each later Tin as the form adds one.
  steps: send.steps
    ? keyed(send.steps)
    : send.followUps.reduce<StepFormData[]>(
        (steps, _, i) => withMessageAdded(steps, i + 1),
        [newStep("SEND")],
      ),
  stopOnOrder: send.stopOnOrder,
  stopOnReply: send.stopOnReply,
  name: name.slice(0, MARKETING_SEND_NAME_MAX),
});
