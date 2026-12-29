import type { SystemOneAnswer } from '@repo/agent-blueprint';

/** Where a learned detail came from: the channel's profile, or a chat. */
export type AgentLearnFactSource = 'page' | 'chat';

export interface IAgentLearnFact {
    value: string;
    /** The shop's own words the detail was read from. */
    quote: string;
    source: AgentLearnFactSource;
    accountId: string;
    /** Found by the second, careful pass. */
    escalated: boolean;
}

/** One picked channel as the run saw it. */
export interface IAgentLearnSource {
    accountId: string;
    name: string;
    platform: string;
    profileLines: number;
    chats: number;
    /** Reading failed; the run went on with the others. */
    failed: boolean;
}

/** What a finished run learned: the draft the builder opens. */
export interface IAgentLearnDraft {
    answers: Record<string, SystemOneAnswer>;
    facts: Record<string, IAgentLearnFact>;
    greeting: string;
    /** Question and field ids the careful pass looked at again. */
    escalated: string[];
}

/** A line sent to apps/ai, with an id the facts point back to. */
export interface IAgentLearnLine {
    id: string;
    role: 'profile' | 'shop' | 'customer';
    text: string;
    chat?: number;
}

export interface IAgentLearnSourcePayload {
    id: string;
    name: string;
    platform: string;
    messages: IAgentLearnLine[];
}

/** One NDJSON event from apps/ai `/decision/learn`. */
export interface IAgentLearnAiEvent {
    type: 'step' | 'usage' | 'result' | 'error';
    step?: string;
    status?: 'running' | 'done' | 'skipped' | 'failed';
    usage?: {
        step: string;
        model: string;
        usage: unknown;
    };
    result?: {
        answers: Record<string, SystemOneAnswer>;
        facts: Record<
            string,
            {
                value: string;
                quote: string;
                message_id: string;
                escalated?: boolean;
            }
        >;
        greeting: string;
        escalated: string[];
    };
}
