import {
    TOOL_NOTE_INPUT_MAX_CHARS,
    TOOL_NOTE_LABEL,
    TOOL_NOTE_LABEL_ESCAPED,
    TOOL_NOTE_RESULT_MAX_CHARS,
    TOOL_NOTE_SKIPPED_TOOLS,
} from '../constants/tool-note.constant';

function cut(text: string, max: number): string {
    return text.length > max ? `${text.slice(0, max)}...` : text;
}

/** apps/ai wraps a tool's output as `[{ text }]`; show the text, else JSON. */
export function toolResultText(output: unknown, max: number): string {
    const texts = Array.isArray(output)
        ? output.map(part =>
              typeof part?.text === 'string' ? part.text : undefined
          )
        : [];
    const text =
        texts.length && texts.every(Boolean)
            ? texts.join(' ')
            : JSON.stringify(output ?? null);
    // One line: a newline inside a result would read as another note.
    return cut(text.replace(/\s+/g, ' '), max);
}

/** apps/ai reports a failed tool as `{ error }` or `{ ok: false, reason }`. */
function failure(output: unknown): string | undefined {
    const out = (output ?? {}) as Record<string, unknown>;
    if (typeof out.error === 'string') return out.error;
    if (out.ok === false)
        return typeof out.reason === 'string' ? out.reason : 'failed';
    return undefined;
}

/**
 * One line that keeps what a tool call did for later Turns (history is chat
 * text only, so an order code or booking time is otherwise gone), or
 * nothing for a tool not worth remembering.
 */
export function toolNote(
    name: string,
    input: Record<string, unknown>,
    output: unknown
): string | undefined {
    if (TOOL_NOTE_SKIPPED_TOOLS.includes(name)) return undefined;
    const args = cut(JSON.stringify(input ?? {}), TOOL_NOTE_INPUT_MAX_CHARS);
    const failed = failure(output);
    const result =
        failed !== undefined
            ? `failed: ${cut(failed.replace(/\s+/g, ' '), TOOL_NOTE_RESULT_MAX_CHARS)}`
            : toolResultText(output, TOOL_NOTE_RESULT_MAX_CHARS);
    return `${name} ${args} -> ${result}`;
}

/** A customer's text can't pass for a tool results note: its label is
 *  written another way. */
export function withoutToolNoteLabel(text: string): string {
    return text.replaceAll(TOOL_NOTE_LABEL, TOOL_NOTE_LABEL_ESCAPED);
}

/** The history note for a reply's tool results. */
export function toolNotesText(notes: string[]): string {
    return [TOOL_NOTE_LABEL, ...notes.map(n => `- ${n}`)].join('\n');
}
