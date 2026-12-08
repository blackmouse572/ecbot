import { splitReply } from '../../../../src/modules/platform/utils/split-reply.util';

describe('splitReply', () => {
    it('keeps a reply that fits as one part', () => {
        expect(splitReply('Dạ còn ạ.\n\nShop gửi nha.', 500, 3)).toEqual([
            'Dạ còn ạ.\n\nShop gửi nha.',
        ]);
    });

    it('packs paragraphs into as few parts as fit', () => {
        const a = 'a'.repeat(300);
        const b = 'b'.repeat(150);
        const c = 'c'.repeat(300);
        expect(splitReply(`${a}\n\n${b}\n\n${c}`, 500, 3)).toEqual([
            `${a}\n\n${b}`,
            c,
        ]);
    });

    it('breaks a long paragraph at sentences', () => {
        const s1 = `${'x'.repeat(30)}.`;
        const s2 = `${'y'.repeat(30)}!`;
        expect(splitReply(`${s1} ${s2}`, 40, 3)).toEqual([s1, s2]);
    });

    it('breaks a long sentence at words', () => {
        expect(splitReply('một hai ba bốn năm', 8, 3)).toEqual([
            'một hai',
            'ba bốn',
            'năm',
        ]);
    });

    it('cuts past the last part and ends it in "..."', () => {
        const parts = splitReply(
            ['a', 'b', 'c', 'd'].map(l => l.repeat(400)).join('\n\n'),
            500,
            3
        );
        expect(parts).toHaveLength(3);
        expect(parts[2].endsWith('...')).toBe(true);
        expect(parts.every(p => p.length <= 500)).toBe(true);
    });

    it('weighs graphemes with the given weight', () => {
        const emoji = '👍'.repeat(10);
        const parts = splitReply(emoji, 20, 5, g =>
            /\p{Extended_Pictographic}/u.test(g) ? 4 : 1
        );
        expect(parts).toEqual(['👍'.repeat(5), '👍'.repeat(5)]);
    });

    it('drops empty paragraphs', () => {
        expect(splitReply('\n\n  \n\nok\n\n', 500, 3)).toEqual(['ok']);
    });
});
