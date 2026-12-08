import {
    TOOL_NOTE_INPUT_MAX_CHARS,
    TOOL_NOTE_LABEL,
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
    return cut(text, max);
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
    return `${name} ${args} -> ${toolResultText(output, TOOL_NOTE_RESULT_MAX_CHARS)}`;
}

/** The history note for a reply's tool results. */
export function toolNotesText(notes: string[]): string {
    return [TOOL_NOTE_LABEL, ...notes.map(n => `- ${n}`)].join('\n');
}
