import { KakaoPlatformAdapter } from '../../../src/modules/platform/adapters/kakao/kakao.platform-adapter';
import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { CALLBACK, skillRequest } from './kakao.fixtures';

function makeAdapter() {
    const store = new Map<string, unknown>();
    const cache = {
        get: jest.fn(async (k: string) => store.get(k)),
        set: jest.fn(async (k: string, v: unknown) => void store.set(k, v)),
        del: jest.fn(async (k: string) => void store.delete(k)),
    };
    const post = jest.fn();
    const adapter = new KakaoPlatformAdapter(
        { axiosRef: { post } } as any,
        cache as any
    );
    return { adapter, post, cache, store };
}

const account = {
    id: 'acc-k',
    externalId: 'key-1',
    type: ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL,
} as any;

describe('KakaoPlatformAdapter.parse', () => {
    const { adapter } = makeAdapter();

    it('reads the utterance and the per-bot user key', () => {
        const [e] = adapter.parse(skillRequest());
        expect(e).toMatchObject({
            kind: 'message',
            senderId: 'bukUSER',
            recipientId: 'bot-1',
            text: '내일 저녁 4명 예약 가능해요?',
        });
        // Each skill call has its own one-use callback: that keys the dedupe.
        expect(e.dedupeKey).toMatch(/^cb:[0-9a-f]{32}$/);
        expect(e.externalMessageId).toBe(e.dedupeKey);
        // The callback URL answers the customer: it is not kept.
        expect(JSON.stringify(e.raw)).not.toContain(CALLBACK);
    });

    it('gives a call with no callback a key of its own', () => {
        const [a] = adapter.parse(skillRequest({ callbackUrl: null }));
        const [b] = adapter.parse(skillRequest({ callbackUrl: null }));
        expect(a.dedupeKey).not.toBe(b.dedupeKey);
    });

    it('ignores a body that is not a skill request', () => {
        expect(adapter.parse('{}')).toEqual([]);
        expect(adapter.parse('nope')).toEqual([]);
    });

    it('finds the callback only on a Kakao https host', () => {
        expect(KakaoPlatformAdapter.callbackUrl(skillRequest())).toBe(CALLBACK);
        expect(
            KakaoPlatformAdapter.callbackUrl(
                skillRequest({ callbackUrl: 'https://169.254.169.254/x' })
            )
        ).toBeUndefined();
        expect(
            KakaoPlatformAdapter.callbackUrl(
                skillRequest({ callbackUrl: 'http://bot-api.kakao.com/x' })
            )
        ).toBeUndefined();
    });
});

describe('KakaoPlatformAdapter capabilities', () => {
    const { adapter } = makeAdapter();

    it('sends a whole reply as one answer and offers no free messages', () => {
        expect(adapter.capabilities.reply).toEqual({
            audience: 'private',
            maxChars: 1000,
            chainedParts: 3,
            singleMessage: true,
        });
        expect(adapter.capabilities.freeMessageWindowHours).toBeUndefined();
        expect(adapter.verifySignature()).toBe(false);
    });
});

describe('KakaoPlatformAdapter.sendMessage', () => {
    it('answers through the open callback once, in up to 3 bubbles', async () => {
        const { adapter, post } = makeAdapter();
        post.mockResolvedValue({ data: { status: 'SUCCESS' } });
        await adapter.holdCallback(account, 'bukUSER', CALLBACK);

        const long = '가'.repeat(900);
        await adapter.sendMessage(account, 'bukUSER', {
            content: { kind: 'text', text: `${long}\n\n${long}` },
            fallbackText: '',
        });

        expect(post).toHaveBeenCalledWith(CALLBACK, {
            version: '2.0',
            template: {
                outputs: [
                    { simpleText: { text: long } },
                    { simpleText: { text: long } },
                ],
            },
        });

        // The callback is used up: a second send has nowhere to go.
        await expect(
            adapter.sendMessage(account, 'bukUSER', {
                content: { kind: 'text', text: 'again' },
                fallbackText: 'again',
            })
        ).rejects.toMatchObject({
            response: { message: 'kakao.error.replyWindowClosed' },
        });
        expect(post).toHaveBeenCalledTimes(1);
    });

    it('fails when Kakao refuses the callback', async () => {
        const { adapter, post } = makeAdapter();
        post.mockResolvedValue({
            data: { status: 'FAIL', message: 'expired' },
        });
        await adapter.holdCallback(account, 'bukUSER', CALLBACK);
        await expect(
            adapter.sendMessage(account, 'bukUSER', {
                content: { kind: 'text', text: 'hi' },
                fallbackText: 'hi',
            })
        ).rejects.toMatchObject({
            response: { message: 'kakao.error.apiError' },
        });
    });
});
