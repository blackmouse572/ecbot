/** Compare key for a remembered fact: same words, case and spacing ignored. */
export function customerFactKey(text: string): string {
    return text.normalize('NFC').split(/\s+/).join(' ').trim().toLowerCase();
}
