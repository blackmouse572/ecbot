import { ENUM_MARKETING_STEP_TYPE as T } from '../enums/marketing-journey.enum';

/** One step of a send (#506); IF_REPLIED holds the steps of each branch. */
export type IMarketingStep =
    | { type: T.WAIT; hours: number }
    | { type: T.SEND; message: number }
    | { type: T.IF_REPLIED; yes: IMarketingStep[]; no: IMarketingStep[] }
    | { type: T.TAG; tagId: string }
    | { type: T.HANDOVER };

/**
 * Where a customer is in the steps: the index at the top level, then for a
 * step inside a branch the branch (0 = yes, 1 = no) and its index there.
 */
export type IMarketingStepPath = number[];

/**
 * A button under a message: opens `url`, or sends back `reply`, a message
 * the shop wrote ("Gửi tin tiếp"). Exactly one of the two.
 */
export interface IMarketingButton {
    label: string;
    url?: string;
    reply?: string;
}

/** Tin 2 and on: what a SEND step past Tin 1 sends. */
export interface IMarketingFollowUp {
    text: string;
    imageUrl?: string | null;
    buttons?: IMarketingButton[];
}
