import { knowledgeGapKey } from '../../../src/modules/knowledge-base/utils/knowledge-gap-key.util';

describe('knowledgeGapKey', () => {
    it('merges the same question however it is written', () => {
        const key = knowledgeGapKey('Ship ra Phú Quốc không?');

        expect(knowledgeGapKey('  ship  ra phú quốc KHÔNG ')).toBe(key);
        expect(knowledgeGapKey('Ship ra Phú Quốc không?!')).toBe(key);
        // The same letters, decomposed (NFD) as some models send them.
        expect(
            knowledgeGapKey('Ship ra Phú Quốc không?'.normalize('NFD'))
        ).toBe(key);
    });

    it('keeps different questions apart', () => {
        expect(knowledgeGapKey('Ship ra Phú Quốc không?')).not.toBe(
            knowledgeGapKey('Ship ra Côn Đảo không?')
        );
    });

    it('fits the column', () => {
        expect(knowledgeGapKey('a'.repeat(400))).toHaveLength(255);
    });
});
