import { WechatPlatformAdapter } from '../../../src/modules/platform/adapters/wechat/wechat.platform-adapter';
import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { APP_ID } from './wechat.fixtures';

const API = 'https://api.weixin.qq.com';

function makeAdapter() {
    const store = new Map<string, unknown>();
    const cache = {
        get: jest.fn(async (k: string) => store.get(k)),
        set: jest.fn(async (k: string, v: unknown) => void store.set(k, v)),
        del: jest.fn(async (k: string) => void store.delete(k)),
    };
    const post = jest.fn();
    const get = jest.fn();
    const config = {
        get: (k: string) => (k === 'wechat.apiUrl' ? API : undefined),
    };
    const adapter = new WechatPlatformAdapter(
        config as any,
        { axiosRef: { post, get } } as any,
        { decryptToken: (s: string) => s.replace('enc:', '') } as any,
        cache as any
    );
    return { adapter, post, get, cache, store };
}

const account = {
    id: 'acc-1',
    externalId: APP_ID,
    accessToken: 'enc:APP_SECRET',
    type: ENUM_ACCOUNT_TYPE.WECHAT_OA,
} as any;

const xml = (fields: Record<string, string | number>) =>
    `<xml>${Object.entries(fields)
        .map(([k, v]) =>
            typeof v === 'number'
                ? `<${k}>${v}</${k}>`
                : `<${k}><![CDATA[${v}]]></${k}>`
        )
        .join('')}</xml>`;

const base = {
    ToUserName: 'gh_abc',
    FromUserName: 'oOPENID',
    CreateTime: 1700000000,
};

describe('WechatPlatformAdapter.parse', () => {
    const { adapter } = makeAdapter();

    it('reads a text message', () => {
        const [e] = adapter.parse(
            xml({ ...base, MsgType: 'text', Content: '你好', MsgId: 123 })
        );
        expect(e).toMatchObject({
            kind: 'message',
            senderId: 'oOPENID',
            recipientId: 'gh_abc',
            externalMessageId: '123',
            text: '你好',
            timestamp: new Date(1700000000 * 1000),
        });
    });

    it('reads a photo by its link', () => {
        const [e] = adapter.parse(
            xml({
                ...base,
                MsgType: 'image',
                PicUrl: 'https://mmbiz.qpic.cn/x.jpg',
                MediaId: 'm1',
                MsgId: 124,
            })
        );
        expect(e.attachments).toEqual([
            {
                type: 'image',
                url: 'https://mmbiz.qpic.cn/x.jpg',
                raw: expect.anything(),
            },
        ]);
    });

    it('reads a voice note as its transcript when WeChat sends one', () => {
        const [e] = adapter.parse(
            xml({
                ...base,
                MsgType: 'voice',
                MediaId: 'm2',
                Recognition: '明天有位吗',
                MsgId: 125,
            })
        );
        expect(e.text).toBe('明天有位吗');
        expect(e.attachments?.[0].type).toBe('audio');
    });

    it('turns follow and unfollow into follow events with their own key', () => {
        const [follow] = adapter.parse(
            xml({ ...base, MsgType: 'event', Event: 'subscribe' })
        );
        const [unfollow] = adapter.parse(
            xml({ ...base, MsgType: 'event', Event: 'unsubscribe' })
        );
        expect(follow.kind).toBe('follow');
        expect(unfollow.kind).toBe('unfollow');
        expect(follow.dedupeKey).toBe('oOPENID:subscribe:1700000000');
    });

    it('ignores what is not xml', () => {
        expect(adapter.parse('nope')).toEqual([]);
    });
});

describe('WechatPlatformAdapter webhook surface', () => {
    const { adapter } = makeAdapter();

    it('never trusts the shared webhook route', () => {
        // The real ingress checks each account's own token.
        expect(adapter.verifySignature()).toBe(false);
    });

    it('tells the model about a private chat with a byte-safe size', () => {
        expect(adapter.capabilities.reply).toEqual({
            audience: 'private',
            maxChars: 600,
            chainedParts: 3,
        });
        expect(adapter.capabilities.freeMessageWindowHours).toBe(48);
    });
});

describe('WechatPlatformAdapter.sendMessage', () => {
    it('gets a stable token once, then sends a text', async () => {
        const { adapter, post, cache } = makeAdapter();
        post.mockResolvedValueOnce({
            data: { access_token: 'AT', expires_in: 7200 },
        });
        post.mockResolvedValue({ data: { errcode: 0, errmsg: 'ok' } });

        const res = await adapter.sendMessage(account, 'oOPENID', {
            content: { kind: 'text', text: 'Xin chào' },
            fallbackText: 'Xin chào',
        });

        expect(post).toHaveBeenNthCalledWith(1, `${API}/cgi-bin/stable_token`, {
            grant_type: 'client_credential',
            appid: APP_ID,
            secret: 'APP_SECRET',
            force_refresh: false,
        });
        expect(post).toHaveBeenNthCalledWith(
            2,
            `${API}/cgi-bin/message/custom/send?access_token=AT`,
            {
                touser: 'oOPENID',
                msgtype: 'text',
                text: { content: 'Xin chào' },
            }
        );
        expect(cache.set).toHaveBeenCalledWith(
            `wechat-token:${APP_ID}`,
            'AT',
            6900_000
        );
        expect(res.externalId).toEqual(expect.any(String));

        await adapter.sendMessage(account, 'oOPENID', {
            content: { kind: 'text', text: 'Lần hai' },
            fallbackText: 'Lần hai',
        });
        // The cached token is reused: no second token call.
        expect(
            post.mock.calls.filter(([url]) => url.includes('stable_token'))
        ).toHaveLength(1);
    });

    it('splits a long reply into at most 3 messages of 2048 bytes', async () => {
        const { adapter, post, store } = makeAdapter();
        store.set(`wechat-token:${APP_ID}`, 'AT');
        post.mockResolvedValue({ data: { errcode: 0 } });
        const paragraph = '好'.repeat(600); // 1800 bytes
        await adapter.sendMessage(account, 'oOPENID', {
            content: {
                kind: 'text',
                text: [paragraph, paragraph, paragraph].join('\n\n'),
            },
            fallbackText: '',
        });
        const texts = post.mock.calls.map(([, body]) => body.text.content);
        expect(texts).toHaveLength(3);
        for (const t of texts) {
            expect(Buffer.byteLength(t, 'utf8')).toBeLessThanOrEqual(2048);
        }
    });

    it('fetches a fresh token once when WeChat calls it invalid', async () => {
        const { adapter, post, store } = makeAdapter();
        store.set(`wechat-token:${APP_ID}`, 'OLD');
        post.mockResolvedValueOnce({
            data: { errcode: 40001, errmsg: 'invalid credential' },
        });
        post.mockResolvedValueOnce({
            data: { access_token: 'NEW', expires_in: 7200 },
        });
        post.mockResolvedValueOnce({ data: { errcode: 0 } });

        await adapter.sendMessage(account, 'oOPENID', {
            content: { kind: 'text', text: 'hi' },
            fallbackText: 'hi',
        });

        expect(post.mock.calls[1][1]).toMatchObject({ force_refresh: true });
        expect(post.mock.calls[2][0]).toContain('access_token=NEW');
    });

    it('says the 48 hour window closed in its own words', async () => {
        const { adapter, post, store } = makeAdapter();
        store.set(`wechat-token:${APP_ID}`, 'AT');
        post.mockResolvedValue({
            data: { errcode: 45015, errmsg: 'response out of time limit' },
        });
        await expect(
            adapter.sendMessage(account, 'oOPENID', {
                content: { kind: 'text', text: 'hi' },
                fallbackText: 'hi',
            })
        ).rejects.toMatchObject({
            response: { message: 'wechat.error.windowClosed' },
        });
    });

    it('uploads a photo, then sends it by its media id', async () => {
        const { adapter, post, get, store } = makeAdapter();
        store.set(`wechat-token:${APP_ID}`, 'AT');
        get.mockResolvedValueOnce({
            data: Buffer.from('jpeg-bytes'),
            headers: { 'content-type': 'image/jpeg' },
        });
        post.mockResolvedValueOnce({ data: { media_id: 'MEDIA1' } });
        post.mockResolvedValueOnce({ data: { errcode: 0 } });

        await adapter.sendMessage(account, 'oOPENID', {
            content: {
                kind: 'media',
                mediaType: 'image',
                url: 'https://cdn.example.com/menu.jpg',
                size: 10,
                mimeType: 'image/jpeg',
            },
            fallbackText: 'https://cdn.example.com/menu.jpg',
        });

        expect(post.mock.calls[0][0]).toBe(
            `${API}/cgi-bin/media/upload?access_token=AT&type=image`
        );
        expect(post.mock.calls[0][1]).toBeInstanceOf(FormData);
        expect(post.mock.calls[1][1]).toEqual({
            touser: 'oOPENID',
            msgtype: 'image',
            image: { media_id: 'MEDIA1' },
        });
    });

    it('splits a long photo caption into byte-safe messages', async () => {
        const { adapter, post, get, store } = makeAdapter();
        store.set(`wechat-token:${APP_ID}`, 'AT');
        get.mockResolvedValueOnce({
            data: Buffer.from('jpeg-bytes'),
            headers: { 'content-type': 'image/jpeg' },
        });
        post.mockResolvedValueOnce({ data: { media_id: 'MEDIA1' } });
        post.mockResolvedValue({ data: { errcode: 0 } });

        await adapter.sendMessage(account, 'oOPENID', {
            content: {
                kind: 'media',
                mediaType: 'image',
                url: 'https://cdn.example.com/menu.jpg',
                size: 10,
                mimeType: 'image/jpeg',
                caption: '菜单'.repeat(800),
            },
            fallbackText: 'https://cdn.example.com/menu.jpg',
        });

        const texts = post.mock.calls
            .slice(2)
            .map(c => (c[1] as { text: { content: string } }).text.content);
        expect(texts.length).toBeGreaterThan(1);
        expect(texts.length).toBeLessThanOrEqual(2);
        for (const t of texts)
            expect(Buffer.byteLength(t, 'utf8')).toBeLessThanOrEqual(2048);
    });
});

describe('WechatPlatformAdapter.token', () => {
    it('says the IP is not whitelisted, not that the AppSecret is wrong', async () => {
        const { adapter, post } = makeAdapter();
        post.mockResolvedValue({
            data: { errcode: 40164, errmsg: 'invalid ip 1.2.3.4' },
        });
        await expect(adapter.token(account)).rejects.toMatchObject({
            response: { message: 'wechat.error.ipNotWhitelisted' },
        });
    });

    it('says the credentials were refused on a bad AppSecret', async () => {
        const { adapter, post } = makeAdapter();
        post.mockResolvedValue({
            data: { errcode: 40125, errmsg: 'invalid appsecret' },
        });
        await expect(adapter.token(account)).rejects.toMatchObject({
            response: { message: 'wechat.error.credentials' },
        });
    });
});
