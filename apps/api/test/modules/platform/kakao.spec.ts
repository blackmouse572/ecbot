import { KakaoPlatformAdapter } from '../../../src/modules/platform/adapters/kakao/kakao.platform-adapter';
import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { KakaoSkillPublicController } from '../../../src/modules/platform/controllers/kakao-skill.public.controller';
import { ENUM_INBOUND_DROP } from '../../../src/modules/platform/constants/inbound-drop.constant';

const CALLBACK = 'https://bot-api.kakao.com/v1/callback/abc123';

function skillRequest(
    overrides: { utterance?: string; callbackUrl?: string | null } = {}
) {
    const callbackUrl =
        overrides.callbackUrl === undefined ? CALLBACK : overrides.callbackUrl;
    return JSON.stringify({
        intent: { id: 'i1', name: '폴백 블록' },
        userRequest: {
            timezone: 'Asia/Seoul',
            utterance: overrides.utterance ?? '내일 저녁 4명 예약 가능해요?',
            lang: 'ko',
            user: {
                id: 'bukUSER',
                type: 'botUserKey',
                properties: { botUserKey: 'bukUSER' },
            },
            ...(callbackUrl && { callbackUrl }),
        },
        bot: { id: 'bot-1', name: 'Mộc' },
        action: { id: 'a1', name: 'ecbot', params: {} },
    });
}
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
            response: { message: 'kakao.error.replyWindowClosed' },
        });
    });
});
const skillAccount = {
    id: 'acc-k',
    externalId: 'key-1',
    type: ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL,
    config: { skillSecret: 'enc:s3cret' },
};

function setup(found: unknown = skillAccount) {
    const store = new Map<string, unknown>();
    const adapter = new KakaoPlatformAdapter(
        {} as any,
        {
            set: async (k: string, v: unknown) => void store.set(k, v),
        } as any
    );
    const inbox = { accept: jest.fn().mockResolvedValue(undefined) };
    const drops = { report: jest.fn().mockResolvedValue(undefined) };
    const controller = new KakaoSkillPublicController(
        {
            findOne: jest.fn().mockResolvedValue(found),
            decryptToken: (s: string) => s.replace('enc:', ''),
        } as any,
        { get: () => adapter } as any,
        inbox as any,
        drops as any
    );
    const res: any = {
        status: jest.fn(() => res),
        send: jest.fn(() => res),
        json: jest.fn(() => res),
    };
    return { controller, inbox, drops, res, store };
}

const req = (body: string) => ({ rawBody: Buffer.from(body) }) as any;

describe('KakaoSkillPublicController.receive', () => {
    it('holds the callback, queues the message and asks Kakao to wait', async () => {
        const { controller, inbox, res, store } = setup();
        await controller.receive('key-1', 's3cret', req(skillRequest()), res);
        expect(store.get('kakao-callback:acc-k:bukUSER')).toBe(CALLBACK);
        expect(inbox.accept).toHaveBeenCalledWith(
            ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL,
            expect.objectContaining({
                accountKey: 'key-1',
                senderId: 'bukUSER',
                dedupeKey: expect.stringMatching(/^key-1:cb:/),
            })
        );
        expect(inbox.accept.mock.calls[0][1].unanswerable).toBeUndefined();
        expect(res.json).toHaveBeenCalledWith({
            version: '2.0',
            useCallback: true,
        });
    });

    it('refuses a wrong secret', async () => {
        const { controller, inbox, drops, res } = setup();
        await controller.receive('key-1', 'guess', req(skillRequest()), res);
        expect(res.status).toHaveBeenCalledWith(403);
        expect(inbox.accept).not.toHaveBeenCalled();
        expect(drops.report).toHaveBeenCalledWith(
            expect.objectContaining({
                reason: ENUM_INBOUND_DROP.SIGNATURE_REJECTED,
            })
        );
    });

    it('answers at once and reports it when the block has Callback off', async () => {
        const { controller, inbox, drops, res } = setup();
        await controller.receive(
            'key-1',
            's3cret',
            req(skillRequest({ callbackUrl: null })),
            res
        );
        // Stored for staff, but no AI reply: nothing could carry it.
        expect(inbox.accept).toHaveBeenCalledWith(
            ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL,
            expect.objectContaining({ unanswerable: true })
        );
        expect(drops.report).toHaveBeenCalledWith(
            expect.objectContaining({
                reason: ENUM_INBOUND_DROP.KAKAO_CALLBACK_OFF,
            })
        );
        const body = res.json.mock.calls[0][0];
        expect(body.template.outputs[0].simpleText.text).toEqual(
            expect.any(String)
        );
    });

    it('refuses a callback off kakao.com and reports its host only', async () => {
        const { controller, inbox, drops, res, store } = setup();
        await controller.receive(
            'key-1',
            's3cret',
            req(
                skillRequest({ callbackUrl: 'https://evil.example.com/cb/tok' })
            ),
            res
        );
        expect(inbox.accept).toHaveBeenCalledWith(
            ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL,
            expect.objectContaining({ unanswerable: true })
        );
        expect(store.size).toBe(0);
        expect(drops.report).toHaveBeenCalledWith(
            expect.objectContaining({
                reason: ENUM_INBOUND_DROP.KAKAO_CALLBACK_INVALID,
                detail: 'https://evil.example.com',
            })
        );
    });

    it('is not found for an unknown channel', async () => {
        const { controller, res } = setup(null);
        await controller.receive('nope', 's3cret', req(skillRequest()), res);
        expect(res.status).toHaveBeenCalledWith(404);
    });
});
