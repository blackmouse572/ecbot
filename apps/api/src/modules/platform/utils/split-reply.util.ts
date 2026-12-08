/** How much one grapheme counts toward a channel's limit. */
export type GraphemeWeight = (grapheme: string) => number;

const segmenter = new Intl.Segmenter('und', { granularity: 'grapheme' });
const graphemes = (s: string) => [...segmenter.segment(s)].map(g => g.segment);
const SUFFIX = '...';

/**
 * Splits a reply into at most `maxParts` parts that each weigh at most
 * `limit`: paragraphs are packed together while they fit, a paragraph too
 * long for one part breaks at sentences, then at words. Past the last part
 * the text is cut and the last part ends in "...".
 */
export function splitReply(
    text: string,
    limit: number,
    maxParts: number,
    weight: GraphemeWeight = () => 1
): string[] {
    const size = (s: string) => graphemes(s).reduce((n, g) => n + weight(g), 0);
    const parts: string[] = [];
    let open = '';
    const push = (piece: string, sep: string) => {
        const joined = open ? open + sep + piece : piece;
        if (size(joined) <= limit) {
            open = joined;
            return;
        }
        if (open) parts.push(open);
        open = piece;
    };
    for (const paragraph of text.split(/\n\s*\n/)) {
        const p = paragraph.trim();
        if (!p) continue;
        let sep = '\n\n';
        for (const piece of pieces(p, limit, size, weight)) {
            push(piece, sep);
            sep = ' ';
        }
    }
    if (open) parts.push(open);
    if (parts.length <= maxParts) return parts;
    const kept = parts.slice(0, maxParts);
    kept[maxParts - 1] = withSuffix(kept[maxParts - 1], limit, weight);
    return kept;
}

/** A paragraph as pieces that each fit: sentences, else words, else cuts. */
function pieces(
    paragraph: string,
    limit: number,
    size: (s: string) => number,
    weight: GraphemeWeight
): string[] {
    if (size(paragraph) <= limit) return [paragraph];
    return paragraph
        .split(/(?<=[.!?…])\s+/)
        .flatMap(sentence =>
            size(sentence) <= limit
                ? [sentence]
                : sentence
                      .split(/\s+/)
                      .flatMap(word =>
                          size(word) <= limit
                              ? [word]
                              : hardCut(word, limit, weight)
                      )
        );
}

function hardCut(word: string, limit: number, weight: GraphemeWeight) {
    const out: string[] = [];
    let cur = '';
    let used = 0;
    for (const g of graphemes(word)) {
        if (used + weight(g) > limit) {
            out.push(cur);
            cur = '';
            used = 0;
        }
        cur += g;
        used += weight(g);
    }
    return cur ? [...out, cur] : out;
}

function withSuffix(part: string, limit: number, weight: GraphemeWeight) {
    let used = SUFFIX.length;
    let keep = '';
    for (const g of graphemes(part)) {
        used += weight(g);
        if (used > limit) break;
        keep += g;
    }
    return keep.trimEnd() + SUFFIX;
}
