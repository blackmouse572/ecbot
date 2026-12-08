/** Longest tool result kept in a tool note; the rest is cut. */
export const TOOL_NOTE_RESULT_MAX_CHARS = 300;

/** Longest tool input kept in a tool note. */
export const TOOL_NOTE_INPUT_MAX_CHARS = 150;

/**
 * Tools whose result is not worth remembering: a skill's steps and the
 * knowledge base can be read again, a sent image is its own message, and
 * ending a turn returns nothing.
 */
export const TOOL_NOTE_SKIPPED_TOOLS: readonly string[] = [
    'load_skill',
    'search_knowledge',
    'end_without_reply',
    'send_image',
    'send_media',
];

/** Starts the history note that lists a reply's tool results. AGENT.md
 *  names the same label. */
export const TOOL_NOTE_LABEL = '[Tool results]';

/** The label as a customer's own text shows it, so it can't be forged. */
export const TOOL_NOTE_LABEL_ESCAPED = '(Tool results)';
