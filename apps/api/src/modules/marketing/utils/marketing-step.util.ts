import {
    MARKETING_STEPS_MAX,
    MARKETING_WAIT_MAX_HOURS,
} from '../constants/marketing-journey.constant';
import { ENUM_MARKETING_STEP_TYPE as T } from '../enums/marketing-journey.enum';
import {
    IMarketingButton,
    IMarketingFollowUp,
    IMarketingStep,
    IMarketingStepPath,
} from '../interfaces/marketing-step.interface';

const YES = 0;
const NO = 1;

/** The list a path points into, and the index in it. */
function listAt(
    steps: IMarketingStep[],
    path: IMarketingStepPath
): { list: IMarketingStep[]; index: number } | undefined {
    if (path.length === 1) return { list: steps, index: path[0] };
    const parent = steps[path[0]];
    if (parent?.type !== T.IF_REPLIED) return undefined;
    return { list: path[1] === YES ? parent.yes : parent.no, index: path[2] };
}

export function marketingStepAt(
    steps: IMarketingStep[],
    path: IMarketingStepPath
): IMarketingStep | undefined {
    const at = listAt(steps, path);
    return at?.list[at.index];
}

/** The step after the one at `path`, or null when the steps are done. */
export function marketingNextPath(
    steps: IMarketingStep[],
    path: IMarketingStepPath
): IMarketingStepPath | null {
    const at = listAt(steps, path);
    if (at && at.index + 1 < at.list.length) {
        return [...path.slice(0, -1), at.index + 1];
    }
    // The last step of a branch: on with the step after the branch.
    return path.length > 1 ? marketingNextPath(steps, [path[0]]) : null;
}

/** Into the branch an IF_REPLIED at `path` picks, past it when that branch is empty. */
export function marketingBranchPath(
    steps: IMarketingStep[],
    path: IMarketingStepPath,
    replied: boolean
): IMarketingStepPath | null {
    const step = marketingStepAt(steps, path);
    const branch = replied ? YES : NO;
    const list =
        step?.type === T.IF_REPLIED ? (replied ? step.yes : step.no) : [];
    return list.length ? [...path, branch, 0] : marketingNextPath(steps, path);
}

/**
 * Why the steps cannot run, as a message key, or null when they can. A send
 * with `messages` messages (Tin 1 and its follow-ups) may send any of them;
 * a branch holds no branch of its own.
 */
export function marketingStepsError(
    steps: IMarketingStep[],
    messages: number
): string | null {
    const all = steps.flatMap(s =>
        s.type === T.IF_REPLIED ? [s, ...s.yes, ...s.no] : [s]
    );
    const nested = steps.some(
        s =>
            s.type === T.IF_REPLIED &&
            [...s.yes, ...s.no].some(b => b.type === T.IF_REPLIED)
    );
    const valid = all.every(s => {
        switch (s.type) {
            case T.WAIT:
                return (
                    Number.isInteger(s.hours) &&
                    s.hours >= 1 &&
                    s.hours <= MARKETING_WAIT_MAX_HOURS
                );
            case T.SEND:
                return (
                    Number.isInteger(s.message) &&
                    s.message >= 0 &&
                    s.message < messages
                );
            case T.TAG:
                return typeof s.tagId === 'string' && s.tagId.length > 0;
            case T.IF_REPLIED:
                return Array.isArray(s.yes) && Array.isArray(s.no);
            case T.HANDOVER:
                return true;
            default:
                return false;
        }
    });
    if (nested || !valid || all.length > MARKETING_STEPS_MAX) {
        return 'marketingSend.error.stepsInvalid';
    }
    if (!all.some(s => s.type === T.SEND)) {
        return 'marketingSend.error.stepsNoSend';
    }
    return null;
}

/** Message `index` of a send: 0 is Tin 1, then its follow-ups. */
export function marketingMessage(
    send: {
        text: string;
        imageUrl?: string | null;
        buttons?: IMarketingButton[];
        followUps?: IMarketingFollowUp[];
    },
    index: number
): IMarketingFollowUp | undefined {
    if (index === 0) {
        return {
            text: send.text,
            imageUrl: send.imageUrl,
            buttons: send.buttons,
        };
    }
    return send.followUps?.[index - 1];
}
