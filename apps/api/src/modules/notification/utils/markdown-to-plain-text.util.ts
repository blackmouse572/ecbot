/** Markup outside code spans: emphasis, strike-through. */
function stripInline(text: string): string {
    return text
        .replace(/(\*\*|__)(.*?)\1/g, '$2')
        .replace(/\*(.*?)\*/g, '$1')
        .replace(/(^|\W)_(.*?)_(?=\W|$)/g, '$1$2')
        .replace(/~~(.*?)~~/g, '$1');
}

/**
 * A staff note is Markdown, but the bell row and a push alert show plain text:
 * keep the words, drop the markup (emphasis, list markers, link targets) and
 * fold the lines into one. Code spans keep their text as written, so
 * `token_limit` is not read as emphasis.
 */
export function markdownToPlainText(markdown: string): string {
    return markdown
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/^\s{0,3}#{1,6}\s+/gm, '')
        .replace(/^\s{0,3}>\s?/gm, '')
        .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
        .split(/`([^`]*)`/)
        .map((part, index) => (index % 2 ? part : stripInline(part)))
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
}
