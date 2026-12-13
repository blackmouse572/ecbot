/**
 * The key that merges the same question asked by several customers: NFC,
 * lower case, single spaces, no closing punctuation. "Ship ra Phú Quốc
 * không?" and " ship ra phú quốc KHÔNG " share one key.
 */
export function knowledgeGapKey(question: string): string {
    return question
        .normalize('NFC')
        .toLocaleLowerCase('vi')
        .replace(/\s+/g, ' ')
        .replace(/[\s?!.。？！…]+$/u, '')
        .trim()
        .slice(0, 255);
}
