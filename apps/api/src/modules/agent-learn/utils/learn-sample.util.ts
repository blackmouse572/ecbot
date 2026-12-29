import {
    buildSuggestQuestions,
    type SystemOneQuestion,
} from '@repo/agent-blueprint';
import type { ILearnRead } from '@app/modules/platform/interfaces/learn-read.interface';
import {
    AGENT_LEARN_LINE_MAX,
    AGENT_LEARN_MIN_LINE,
    AGENT_LEARN_SAMPLE_MAX,
} from '../constants/agent-learn.constant';
import type {
    AgentLearnFactSource,
    IAgentLearnLine,
    IAgentLearnSourcePayload,
} from '../interfaces/agent-learn.interface';

export interface ILearnSourceRead {
    accountId: string;
    name: string;
    platform: string;
    read: ILearnRead;
}

export interface ILearnSample {
    sources: IAgentLearnSourcePayload[];
    /** Chats each source kept, by account id. */
    chats: Record<string, number>;
}

const norm = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();
const cut = (text: string) => text.trim().slice(0, AGENT_LEARN_LINE_MAX);

/**
 * Step 2 (trim), no model: each channel's profile lines, then from its chats
 * only the shop's replies and the customer line just before each one. Short
 * lines ("ok", "dạ") and replies the shop already gave word for word (a bot's
 * greeting) are dropped. Every channel gets an equal share of the budget.
 * Line ids (`p<source>.<n>`, `c<source>.<chat>.<n>`) are what facts point back to.
 */
export function trimLearnSample(
    reads: ILearnSourceRead[],
    budget = AGENT_LEARN_SAMPLE_MAX
): ILearnSample {
    const share = Math.floor(budget / Math.max(1, reads.length));
    const seenReplies = new Set<string>();
    const chats: Record<string, number> = {};
    const sources = reads.map((r, si) => {
        let left = share;
        const take = (line: IAgentLearnLine) => {
            if (line.text.length > left) return false;
            left -= line.text.length;
            messages.push(line);
            return true;
        };
        const messages: IAgentLearnLine[] = [];
        r.read.profile.forEach((text, i) => {
            if (text.trim())
                take({ id: `p${si}.${i}`, role: 'profile', text: cut(text) });
        });
        let kept = 0;
        r.read.chats.forEach((chat, ci) => {
            const lines: IAgentLearnLine[] = [];
            let lastCustomer: IAgentLearnLine | null = null;
            chat.forEach((line, li) => {
                const text = cut(line.text);
                const id = `c${si}.${ci}.${li}`;
                if (!line.fromShop) {
                    lastCustomer = { id, role: 'customer', text, chat: ci };
                    return;
                }
                const key = norm(text);
                if (text.length < AGENT_LEARN_MIN_LINE || seenReplies.has(key))
                    return;
                seenReplies.add(key);
                if (lastCustomer) lines.push(lastCustomer);
                lastCustomer = null;
                lines.push({ id, role: 'shop', text, chat: ci });
            });
            if (!lines.length) return;
            const size = lines.reduce((n, l) => n + l.text.length, 0);
            if (size > left) return;
            lines.forEach(take);
            kept++;
        });
        chats[r.accountId] = kept;
        return {
            id: r.accountId,
            name: r.name,
            platform: r.platform,
            messages,
        };
    });
    return { sources, chats };
}

/** Which channel and kind a line id names, for a fact's source tag. */
export function lineSource(
    lineId: string,
    sources: { id: string }[]
): { accountId: string; source: AgentLearnFactSource } | null {
    const match = /^([pc])(\d+)\./.exec(lineId);
    const account = match ? sources[Number(match[2])] : undefined;
    if (!match || !account) return null;
    return {
        accountId: account.id,
        source: match[1] === 'p' ? 'page' : 'chat',
    };
}

/**
 * The builder's typed questions. With more than one channel, each channel
 * also gets its own business-type question, so apps/ai can tell when the
 * picked channels are different businesses (the owner then picks the main one).
 */
export function buildLearnQuestions(
    sources: { id: string; name: string }[]
): Record<string, SystemOneQuestion> {
    const questions = buildSuggestQuestions();
    const businessType = questions.business_type;
    if (businessType.type !== 'choice') return questions;
    // The suggest question reads an owner's description; here the state is
    // the shop's own channel lines.
    questions.business_type = {
        ...businessType,
        instructions:
            "The state is a shop's own chat channels: their profile lines and the shop's replies to customers. Which kind of business is it?",
    };
    if (sources.length > 1) {
        for (const s of sources) {
            questions[`business_type__${s.id}`] = {
                ...businessType,
                instructions: `The state is a shop's own chat channels. Which kind of business is the channel "${s.name}" (id ${s.id}), judged from its lines only?`,
            };
        }
    }
    return questions;
}
