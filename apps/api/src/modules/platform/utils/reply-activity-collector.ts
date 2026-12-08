import { ENUM_CONVERSATION_ACTIVITY_KIND } from '@app/modules/conversation/enums/conversation-activity.enum';
import {
    ConversationActivityBuiltInToolKind,
    IConversationActivitySource,
    IConversationActivityTool,
    IReplyActivity,
} from '@app/modules/conversation/interfaces/conversation-activity.interface';
import { toolNote } from './tool-note.util';

/** apps/ai's tool for ending a turn with no message (llm/tools/constants.py). */
const END_WITHOUT_REPLY_TOOL = 'end_without_reply';

/** The UI-message part fields the collector reads; parts are free-form JSON. */
type StreamPart = { type: string } & Record<string, unknown>;

/**
 * `data-tool-meta` kinds of the built-in tools (apps/ai SYSTEM_TOOL_KINDS).
 * `image` is left out: the sent image is its own record, as in the live chat.
 */
const BUILT_IN_TOOL_KINDS: readonly string[] = ['customer', 'tag', 'followup'];

const isBuiltInToolKind = (
    kind: string
): kind is ConversationActivityBuiltInToolKind =>
    BUILT_IN_TOOL_KINDS.includes(kind);

/**
 * Reads what the agent did off a reply stream (#286): skills it loaded,
 * built-in tool calls (a handoff tag among them) and the knowledge search
 * before the reply, with the sources apps/ai reports at the end. Registry
 * tool calls are not collected as activities (the tool executor already
 * persists them), and neither is reasoning. Every tool result, registry
 * tools included, also becomes a short tool note for later Turns.
 */
export class ReplyActivityCollector {
    private readonly list: IReplyActivity[] = [];
    private readonly toolInputs = new Map<
        string,
        { name?: string; input: Record<string, unknown> }
    >();
    private readonly toolCalls = new Map<string, IReplyActivity>();
    private readonly toolNames = new Set<string>();
    private knowledge?: IReplyActivity;
    private readonly steered: string[] = [];
    private readonly notes: string[] = [];

    observe(part: StreamPart): void {
        if (part.type === 'data-steered') {
            const ids = (part.data as { messageIds?: unknown } | undefined)
                ?.messageIds;
            if (Array.isArray(ids))
                this.steered.push(
                    ...ids.filter((id): id is string => typeof id === 'string')
                );
        } else if (part.type === 'tool-input-start') {
            if (typeof part.toolName === 'string')
                this.toolNames.add(part.toolName);
        } else if (part.type === 'tool-input-available') {
            if (part.toolName === END_WITHOUT_REPLY_TOOL) {
                const reason = (part.input as { reason?: unknown } | undefined)
                    ?.reason;
                this.list.push({
                    kind: ENUM_CONVERSATION_ACTIVITY_KIND.NO_REPLY,
                    // The label column holds 120 characters.
                    ...(typeof reason === 'string' &&
                        reason && { label: reason.slice(0, 120) }),
                    at: new Date(),
                });
            }
            if (typeof part.toolCallId === 'string')
                this.toolInputs.set(part.toolCallId, {
                    ...(typeof part.toolName === 'string' && {
                        name: part.toolName,
                    }),
                    input: (part.input as Record<string, unknown>) ?? {},
                });
        } else if (part.type === 'data-tool-meta') {
            const kind = (part.data as { kind?: unknown } | undefined)?.kind;
            if (typeof part.id !== 'string' || typeof kind !== 'string') return;
            const call = this.toolInputs.get(part.id);
            if (isBuiltInToolKind(kind)) {
                const activity: IReplyActivity = {
                    kind: ENUM_CONVERSATION_ACTIVITY_KIND.TOOL,
                    label: call?.name,
                    tool: { kind, args: call?.input ?? {} },
                    at: new Date(),
                };
                this.toolCalls.set(part.id, activity);
                this.list.push(activity);
                return;
            }
            if (kind !== 'skill') return;
            const slug = call?.input.slug;
            this.list.push({
                kind: ENUM_CONVERSATION_ACTIVITY_KIND.SKILL,
                ...(typeof slug === 'string' && { label: slug }),
                at: new Date(),
            });
        } else if (part.type === 'tool-output-available') {
            const call =
                typeof part.toolCallId === 'string'
                    ? this.toolInputs.get(part.toolCallId)
                    : undefined;
            const note =
                call?.name && toolNote(call.name, call.input, part.output);
            if (note) this.notes.push(note);
            const tool =
                typeof part.toolCallId === 'string'
                    ? this.toolCalls.get(part.toolCallId)?.tool
                    : undefined;
            if (tool) applyToolOutput(tool, part.output);
        } else if (part.type === 'data-knowledge') {
            const count = (part.data as { count?: unknown } | undefined)?.count;
            if (typeof count !== 'number' || count <= 0) return;
            this.knowledge = {
                kind: ENUM_CONVERSATION_ACTIVITY_KIND.KNOWLEDGE,
                count,
                at: new Date(),
            };
            this.list.push(this.knowledge);
        } else if (part.type === 'message-metadata' && this.knowledge) {
            const sources = toSources(
                (part.messageMetadata as { sources?: unknown } | undefined)
                    ?.sources
            );
            if (sources.length) this.knowledge.sources = sources;
        }
    }

    get activities(): IReplyActivity[] {
        return this.list;
    }

    /** One line per tool result, kept on the reply for later Turns. */
    get toolNotes(): string[] {
        return this.notes;
    }

    /** The customer's newer messages apps/ai took into this turn (steering). */
    get steeredMessageIds(): string[] {
        return this.steered;
    }

    /** The agent called a tool: its side effects already happened. */
    get toolCalled(): boolean {
        return this.toolNames.size > 0;
    }

    /** The agent chose to send nothing this turn (apps/ai end_without_reply). */
    get endedWithoutReply(): boolean {
        return this.toolNames.has(END_WITHOUT_REPLY_TOOL);
    }
}

/**
 * A built-in tool reports failure as `{ error }` or `{ ok: false, reason }`
 * (apps/ai system_tools.py); a tag that fired a handoff reads as a handoff.
 */
function applyToolOutput(
    tool: IConversationActivityTool,
    output: unknown
): void {
    const out = (output ?? {}) as Record<string, unknown>;
    if (typeof out.error === 'string') tool.error = out.error;
    else if (out.ok === false)
        tool.error = typeof out.reason === 'string' ? out.reason : 'failed';
    else tool.result = output;
    if (tool.kind === 'tag' && out.triggeredHandoff === true)
        tool.kind = 'handoff';
}

/** apps/ai's `{ id, title, source_url }` sources, labelled by title only. */
function toSources(raw: unknown): IConversationActivitySource[] {
    if (!Array.isArray(raw)) return [];
    return raw
        .filter(
            (s): s is { id: string; title?: unknown; source_url?: unknown } =>
                typeof s?.id === 'string'
        )
        .map(s => ({
            id: s.id,
            ...(typeof s.title === 'string' && s.title && { title: s.title }),
            ...(typeof s.source_url === 'string' &&
                s.source_url && { sourceUrl: s.source_url }),
        }));
}
