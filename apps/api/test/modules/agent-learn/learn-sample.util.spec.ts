import {
    buildLearnQuestions,
    lineSource,
    trimLearnSample,
} from '../../../src/modules/agent-learn/utils/learn-sample.util';

const read = (
    accountId: string,
    profile: string[],
    chats: { fromShop: boolean; text: string }[][]
) => ({
    accountId,
    name: `Shop ${accountId}`,
    platform: 'FACEBOOK_PAGE',
    read: {
        profile,
        chats: chats.map(c =>
            c.map((l, i) => ({ id: `m${i}`, at: new Date(), ...l }))
        ),
    },
});

describe('trimLearnSample', () => {
    it('keeps profile lines, shop replies and the customer line before each', () => {
        const sample = trimLearnSample([
            read(
                'a1',
                ['Tên: Lumi Coffee', '  '],
                [
                    [
                        { fromShop: false, text: 'Chào shop' },
                        { fromShop: false, text: 'Giá cà phê sữa bao nhiêu?' },
                        { fromShop: true, text: 'Dạ cà phê sữa 35.000đ ạ' },
                        { fromShop: true, text: 'ok' },
                    ],
                ]
            ),
        ]);
        expect(sample.sources[0].messages).toEqual([
            { id: 'p0.0', role: 'profile', text: 'Tên: Lumi Coffee' },
            {
                id: 'c0.0.1',
                role: 'customer',
                text: 'Giá cà phê sữa bao nhiêu?',
                chat: 0,
            },
            {
                id: 'c0.0.2',
                role: 'shop',
                text: 'Dạ cà phê sữa 35.000đ ạ',
                chat: 0,
            },
        ]);
        expect(sample.chats).toEqual({ a1: 1 });
    });

    it('drops a reply the shop already gave word for word, and chats with nothing left', () => {
        const greeting = { fromShop: true, text: 'Xin chào, shop giúp gì ạ?' };
        const sample = trimLearnSample([
            read(
                'a1',
                [],
                [
                    [greeting],
                    [{ ...greeting, text: ' xin chào,  shop giúp gì ạ? ' }],
                ]
            ),
        ]);
        expect(sample.sources[0].messages).toHaveLength(1);
        expect(sample.chats.a1).toBe(1);
    });

    it('gives each channel an equal share and keeps whole chats only', () => {
        const long = 'x'.repeat(30);
        const chat = [{ fromShop: true, text: long }];
        const sample = trimLearnSample(
            [
                read(
                    'a1',
                    [],
                    [chat, [{ fromShop: true, text: 'y'.repeat(30) }]]
                ),
                read('a2', [], [[{ fromShop: true, text: 'z'.repeat(30) }]]),
            ],
            100
        );
        // 50 each: a1 fits one 30-char chat, not two.
        expect(sample.chats).toEqual({ a1: 1, a2: 1 });
    });
});

describe('lineSource', () => {
    const sources = [{ id: 'a1' }, { id: 'a2' }];
    it('maps profile and chat line ids to their channel', () => {
        expect(lineSource('p1.0', sources)).toEqual({
            accountId: 'a2',
            source: 'page',
        });
        expect(lineSource('c0.3.2', sources)).toEqual({
            accountId: 'a1',
            source: 'chat',
        });
    });
    it('returns null for an id that names no channel', () => {
        expect(lineSource('c7.0.0', sources)).toBeNull();
        expect(lineSource('nope', sources)).toBeNull();
    });
});

describe('buildLearnQuestions', () => {
    it('asks one business type per channel only when there are several', () => {
        const one = buildLearnQuestions([{ id: 'a1', name: 'A' }]);
        expect(
            Object.keys(one).some(k => k.startsWith('business_type__'))
        ).toBe(false);
        const two = buildLearnQuestions([
            { id: 'a1', name: 'A' },
            { id: 'a2', name: 'B' },
        ]);
        expect(two.business_type__a1).toBeDefined();
        expect(two.business_type__a2).toBeDefined();
        expect(two.business_type.instructions).toContain('chat channels');
    });
});
