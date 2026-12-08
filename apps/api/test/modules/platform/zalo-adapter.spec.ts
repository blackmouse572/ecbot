import { createHash, createHmac } from 'crypto';
import { ZaloPlatformAdapter } from '../../../src/modules/platform/adapters/zalo/zalo.platform-adapter';

const APP_ID = 'app-123';
const APP_SECRET = 'sekret';
const config = {
    get: (k: string) =>
        k === 'oauth.zalo.appId'
            ? APP_ID
            : k === 'oauth.zalo.appSecret'
              ? APP_SECRET
              : undefined,
};

function makeAdapter(
    http: any = { axiosRef: { post: jest.fn(), get: jest.fn() } }
) {
    return new ZaloPlatformAdapter(
        config as any,
        http as any,
        {
            decryptToken: () => 'TOKEN',
        } as any
    );
}

// A button payload: ecbot_action:<HMAC(appSecret, action)[0:16]>.<action>
const tap = (action: string) =>
    `ecbot_action:${createHmac('sha256', APP_SECRET).update(action).digest('hex').slice(0, 16)}.${action}`;

// mac = SHA256(appId + rawBody + timestamp + appSecret)
const sign = (body: string, timestamp: string) =>
    'mac=' +
    createHash('sha256')
        .update(APP_ID + body + timestamp + APP_SECRET, 'utf8')
        .digest('hex');

describe('ZaloPlatformAdapter.verifySignature', () => {
    // Freshness guard rejects stale timestamps, so sign against "now".
    const now = String(Date.now());
    const body = JSON.stringify({ timestamp: now, sender: { id: 'S' } });

    it('accepts a correct signature', () => {
        const a = makeAdapter();
        expect(
            a.verifySignature(body, { 'x-zevent-signature': sign(body, now) })
        ).toBe(true);
    });

    it('accepts a bare hash without the "mac=" prefix', () => {
        const a = makeAdapter();
        const bare = sign(body, now).slice(4);
        expect(a.verifySignature(body, { 'x-zevent-signature': bare })).toBe(
            true
        );
    });

    it('rejects a tampered body', () => {
        const a = makeAdapter();
        const tampered = JSON.stringify({
            timestamp: now,
            sender: { id: 'HACKER' },
        });
        expect(
            a.verifySignature(tampered, {
                'x-zevent-signature': sign(body, now),
            })
        ).toBe(false);
    });

    it('rejects when the timestamp differs from the signed one', () => {
        const a = makeAdapter();
        expect(
            a.verifySignature(body, {
                'x-zevent-signature': sign(body, '9999999999999'),
            })
        ).toBe(false);
    });

    it('rejects a valid signature with a stale timestamp (replay guard)', () => {
        const a = makeAdapter();
        const stale = String(Date.now() - 10 * 60 * 1000); // 10 min ago
        const staleBody = JSON.stringify({
            timestamp: stale,
            sender: { id: 'S' },
        });
        // signature is correct for the stale body — only freshness rejects it
        expect(
            a.verifySignature(staleBody, {
                'x-zevent-signature': sign(staleBody, stale),
            })
        ).toBe(false);
    });

    it('rejects a missing signature header', () => {
        const a = makeAdapter();
        expect(a.verifySignature(body, {})).toBe(false);
    });

    it('rejects an unparseable body', () => {
        const a = makeAdapter();
        expect(
            a.verifySignature('not-json', {
                'x-zevent-signature': 'mac=deadbeef',
            })
        ).toBe(false);
    });
});

describe('ZaloPlatformAdapter.parse', () => {
    const wrap = (event: any) =>
        JSON.stringify({
            app_id: APP_ID,
            recipient: { id: 'OA' },
            timestamp: '1580890668038',
            ...event,
        });

    it('normalizes a text message', () => {
        const a = makeAdapter();
        const [e] = a.parse(
            wrap({
                event_name: 'user_send_text',
                sender: { id: 'S' },
                message: { msg_id: 'm1', text: 'hi' },
            })
        );
        expect(e).toMatchObject({
            kind: 'message',
            accountKey: 'OA',
            senderId: 'S',
            recipientId: 'OA',
            text: 'hi',
            externalMessageId: 'm1',
        });
        expect(e.timestamp).toEqual(new Date(1580890668038));
    });

    it('keys each reaction event apart from the message it reacts to', () => {
        const a = makeAdapter();
        const reaction = (icon: string, timestamp: string) =>
            a.parse(
                wrap({
                    event_name: 'user_react_message',
                    sender: { id: 'S' },
                    timestamp,
                    message: { msg_id: 'm1' },
                    reaction: { r_msg_id: 'm1', icon },
                })
            )[0];
        const first = reaction('/-heart', '1580890668038');
        const second = reaction('/-strong', '1580890669038');
        expect(first.kind).toBe('reaction');
        expect(first.reaction?.messageId).toBe('m1');
        expect(first.externalMessageId).not.toBe('m1');
        expect(second.externalMessageId).not.toBe(first.externalMessageId);
    });

    it('keys a react and an unreact apart even without a timestamp', () => {
        const a = makeAdapter();
        const reaction = (icon: string) =>
            a.parse(
                JSON.stringify({
                    app_id: APP_ID,
                    recipient: { id: 'OA' },
                    event_name: 'user_react_message',
                    sender: { id: 'S' },
                    reaction: { r_msg_id: 'm1', icon },
                })
            )[0];
        expect(reaction('').externalMessageId).not.toBe(
            reaction('/-heart').externalMessageId
        );
    });

    it.each(['follow', 'unfollow'] as const)(
        'reads a %s from the follower id, keyed for dedupe',
        kind => {
            const [e] = makeAdapter().parse(
                JSON.stringify({
                    app_id: APP_ID,
                    oa_id: 'OA',
                    event_name: kind,
                    follower: { id: 'F' },
                    source: 'oa_profile',
                    timestamp: '1580890668038',
                })
            );
            expect(e).toMatchObject({
                kind,
                accountKey: 'OA',
                senderId: 'F',
                externalMessageId: `${kind}:F:1580890668038`,
            });
        }
    );

    // A GMF group chat posts to the same webhook URL with a top-level
    // group_id. Replying 1-1 would DM each group member, so drop it.
    it('ignores a message sent in a GMF group chat', () => {
        const a = makeAdapter();
        expect(
            a.parse(
                wrap({
                    event_name: 'user_send_text',
                    group_id: 'f414c8f76fa586fbdfb4',
                    sender: { id: 'S' },
                    message: { msg_id: 'm1', text: 'hi' },
                })
            )
        ).toEqual([]);
    });

    it('normalizes an image attachment', () => {
        const a = makeAdapter();
        const [e] = a.parse(
            wrap({
                event_name: 'user_send_image',
                sender: { id: 'S' },
                message: {
                    msg_id: 'm2',
                    attachments: [
                        { type: 'image', payload: { url: 'http://img' } },
                    ],
                },
            })
        );
        expect(e.kind).toBe('message');
        expect(e.attachments).toEqual([
            {
                type: 'image',
                url: 'http://img',
                raw: { type: 'image', payload: { url: 'http://img' } },
            },
        ]);
    });

    it('maps gif attachments to image, links to share and unknown types to file', () => {
        const a = makeAdapter();
        const [e] = a.parse(
            wrap({
                event_name: 'user_send_gif',
                sender: { id: 'S' },
                message: {
                    msg_id: 'm3',
                    attachments: [
                        { type: 'gif', payload: { url: 'http://g' } },
                        { type: 'link', payload: { url: 'http://l' } },
                        { type: 'business_card', payload: {} },
                    ],
                },
            })
        );
        expect(e.attachments?.map(x => x.type)).toEqual([
            'image',
            'share',
            'file',
        ]);
    });

    const typed = (text: string) =>
        makeAdapter().parse(
            wrap({
                event_name: 'user_send_text',
                sender: { id: 'S' },
                message: { msg_id: 'm9', text },
            })
        )[0];

    it('reads a tapped quick reply back as an action', () => {
        expect(
            typed(tap('{"id":"marketing.stop","value":"dừng"}'))
        ).toMatchObject({
            kind: 'message',
            text: 'dừng',
            action: { id: 'marketing.stop', value: 'dừng' },
        });
    });

    it('keeps typed text that only looks like a button tap', () => {
        const forged = 'ecbot_action:0000000000000000.{"id":"marketing.stop"}';
        const e = typed(forged);
        expect(e.action).toBeUndefined();
        expect(e.text).toBe(forged);
    });

    it('keeps the text of a signed tap whose action has no value', () => {
        const e = typed(tap('plain-id'));
        expect(e.action).toEqual({ id: 'plain-id' });
        expect(e.text).toBe(tap('plain-id'));
    });

    it('classifies oa_send_text as echo', () => {
        const a = makeAdapter();
        const [e] = a.parse(
            wrap({
                event_name: 'oa_send_text',
                sender: { id: 'OA' },
                message: { msg_id: 'm4', text: 'reply' },
            })
        );
        expect(e.kind).toBe('echo');
    });

    it('classifies user_seen_message as read and user_received_message as delivery', () => {
        const a = makeAdapter();
        const [seen] = a.parse(
            wrap({ event_name: 'user_seen_message', sender: { id: 'S' } })
        );
        const [received] = a.parse(
            wrap({ event_name: 'user_received_message', sender: { id: 'S' } })
        );
        expect(seen.kind).toBe('read');
        expect(received.kind).toBe('delivery');
    });

    it('keeps the receipted message ids, not as the event id', () => {
        const a = makeAdapter();
        const [seen] = a.parse(
            wrap({
                event_name: 'user_seen_message',
                sender: { id: 'S' },
                message: { msg_ids: ['m1', 'm2'] },
            })
        );
        const [received] = a.parse(
            wrap({
                event_name: 'user_received_message',
                sender: { id: 'S' },
                message: { msg_id: 'm3' },
            })
        );
        expect(seen.receipt).toEqual({ externalMessageIds: ['m1', 'm2'] });
        expect(received.receipt).toEqual({ externalMessageIds: ['m3'] });
        expect(seen.externalMessageId).toBeUndefined();
        expect(received.externalMessageId).toBeUndefined();
    });

    it('classifies an unknown event name as unknown', () => {
        const a = makeAdapter();
        const [e] = a.parse(
            wrap({ event_name: 'user_click_chatnow', sender: { id: 'S' } })
        );
        expect(e.kind).toBe('unknown');
    });

    it('returns [] when there is no sender', () => {
        const a = makeAdapter();
        expect(
            a.parse(JSON.stringify({ event_name: 'user_send_text' }))
        ).toEqual([]);
    });

    it('returns [] for parse("null") without throwing', () => {
        const a = makeAdapter();
        expect(a.parse('null')).toEqual([]);
    });

    it('returns [] for an unparseable body without throwing', () => {
        const a = makeAdapter();
        expect(a.parse('not-json')).toEqual([]);
    });
});

const account = { accessToken: 'enc' } as any;

describe('ZaloPlatformAdapter.doSend', () => {
    it('POSTs text to /message/cs with the decrypted token and returns message_id', async () => {
        const post = jest.fn().mockResolvedValue({
            data: { error: 0, data: { message_id: 'zm1' } },
        });
        const a = makeAdapter({ axiosRef: { post } });

        const res = await a.sendMessage(account, 'S', {
            content: { kind: 'text', text: 'hi' },
            fallbackText: 'hi',
        });

        expect(res).toEqual({ externalId: 'zm1' });
        expect(post).toHaveBeenCalledWith(
            expect.stringContaining('/message/cs'),
            { recipient: { user_id: 'S' }, message: { text: 'hi' } },
            {
                headers: {
                    access_token: 'TOKEN',
                    'Content-Type': 'application/json',
                },
            }
        );
    });

    it('sends quick replies as hidden query buttons, at most 5', async () => {
        const post = jest.fn().mockResolvedValue({
            data: { error: 0, data: { message_id: 'zm3' } },
        });
        const a = makeAdapter({ axiosRef: { post } });

        await a.sendMessage(account, 'S', {
            content: { kind: 'text', text: 'Mẫu mới về' },
            fallbackText: 'Mẫu mới về',
            quickReplies: [
                {
                    id: 'marketing.stop',
                    label: 'Không nhận nữa',
                    value: 'dừng',
                },
                { id: 'q1', label: 'Q1' },
                { id: 'q2', label: 'x'.repeat(120) },
                ...[3, 4, 5].map(n => ({ id: `q${n}`, label: `Q${n}` })),
            ],
        });

        const message = post.mock.calls[0][1].message;
        expect(message.text).toBe('Mẫu mới về');
        expect(message.attachment.type).toBe('template');
        expect(message.attachment.payload.buttons).toHaveLength(5);
        expect(message.attachment.payload.buttons[0]).toEqual({
            title: 'Không nhận nữa',
            type: 'oa.query.hide',
            payload: tap('{"id":"marketing.stop","value":"dừng"}'),
        });
        // No value: the label is what the customer "said".
        expect(message.attachment.payload.buttons[1].payload).toBe(
            tap('{"id":"q1","value":"Q1"}')
        );
        // Zalo rejects titles over 100 characters.
        expect(message.attachment.payload.buttons[2].title).toHaveLength(100);
    });

    it('degrades a card to its fallbackText (capabilities all false)', async () => {
        const post = jest.fn().mockResolvedValue({
            data: { error: 0, data: { message_id: 'zm2' } },
        });
        const a = makeAdapter({ axiosRef: { post } });

        await a.sendMessage(account, 'S', {
            content: { kind: 'card', card: { title: 'T', body: 'B' } },
            fallbackText: 'fallback text',
        });

        expect(post.mock.calls[0][1].message).toEqual({
            text: 'fallback text',
        });
    });

    it('throws when Zalo returns a non-zero error code', async () => {
        const post = jest.fn().mockResolvedValue({
            data: { error: -216, message: 'user blocked OA' },
        });
        const a = makeAdapter({ axiosRef: { post } });

        await expect(
            a.sendMessage(account, 'S', {
                content: { kind: 'text', text: 'hi' },
                fallbackText: 'hi',
            })
        ).rejects.toThrow();
    });

    it('throws on empty text without calling the API', async () => {
        const post = jest.fn();
        const a = makeAdapter({ axiosRef: { post } });

        await expect(
            a.sendMessage(account, 'S', {
                content: { kind: 'text', text: '   ' },
                fallbackText: '   ',
            })
        ).rejects.toThrow();
        expect(post).not.toHaveBeenCalled();
    });
});

describe('ZaloPlatformAdapter media', () => {
    const ok = { data: { error: 0, data: { message_id: 'zm9' } } };
    const media = (content: Record<string, unknown>) => ({
        content: { kind: 'media', ...content } as any,
        fallbackText: 'Menu.pdf\nhttps://cdn/menu.pdf',
    });
    afterEach(() => jest.restoreAllMocks());

    it('sends a small JPG as an image template', async () => {
        const post = jest.fn().mockResolvedValue(ok);
        const a = makeAdapter({ axiosRef: { post } });

        await a.sendMessage(
            account,
            'S',
            media({
                url: 'https://cdn/cake.jpg',
                mediaType: 'image',
                mimeType: 'image/jpeg',
                size: 300_000,
            })
        );

        expect(post.mock.calls[0][1].message).toEqual({
            attachment: {
                type: 'template',
                payload: {
                    template_type: 'media',
                    elements: [
                        { media_type: 'image', url: 'https://cdn/cake.jpg' },
                    ],
                },
            },
        });
    });

    it('uploads a PDF under its name, then sends the file token', async () => {
        jest.spyOn(global, 'fetch').mockResolvedValue(
            new Response(Buffer.from('%PDF-1.4'), { status: 200 })
        );
        const post = jest
            .fn()
            .mockResolvedValueOnce({
                data: { error: 0, data: { token: 'TK' } },
            })
            .mockResolvedValueOnce(ok);
        const a = makeAdapter({ axiosRef: { post } });

        const res = await a.sendMessage(
            account,
            'S',
            media({
                url: 'https://cdn/menu.pdf',
                mediaType: 'file',
                name: 'Menu Mộc.pdf',
                mimeType: 'application/pdf',
                size: 2_000_000,
            })
        );

        expect(res).toEqual({ externalId: 'zm9' });
        const [uploadUrl, form] = post.mock.calls[0];
        expect(uploadUrl).toContain('/upload/file');
        expect((form as FormData).get('file')).toMatchObject({
            name: 'Menu Mộc.pdf',
        });
        expect(post.mock.calls[1][1].message).toEqual({
            attachment: { type: 'file', payload: { token: 'TK' } },
        });
    });

    it.each([
        ['the download fails', () => new Response('', { status: 403 }), []],
        [
            'the real file is over 5MB',
            () => new Response(Buffer.alloc(5_000_001), { status: 200 }),
            [],
        ],
        [
            'Zalo rejects the upload',
            () => new Response(Buffer.from('%PDF-1.4'), { status: 200 }),
            [{ data: { error: -201, message: 'quota' } }],
        ],
    ])(
        'sends the PDF as its link when %s',
        async (_label, response, uploads) => {
            jest.spyOn(global, 'fetch').mockResolvedValue(response());
            const post = jest.fn();
            uploads.forEach(u => post.mockResolvedValueOnce(u));
            post.mockResolvedValueOnce(ok);
            const a = makeAdapter({ axiosRef: { post } });

            const res = await a.sendMessage(
                account,
                'S',
                media({
                    url: 'https://cdn/menu.pdf',
                    mediaType: 'file',
                    mimeType: 'application/pdf',
                    size: 2_000_000,
                })
            );

            expect(res).toEqual({ externalId: 'zm9' });
            expect(post.mock.calls.at(-1)[1].message).toEqual({
                text: 'Menu.pdf\nhttps://cdn/menu.pdf',
            });
        }
    );

    it.each([
        [
            'a PDF over 5MB',
            {
                mediaType: 'file',
                mimeType: 'application/pdf',
                size: 14_000_000,
            },
        ],
        [
            'an image over 1MB',
            { mediaType: 'image', mimeType: 'image/jpeg', size: 2_000_000 },
        ],
        [
            'a WebP image',
            { mediaType: 'image', mimeType: 'image/webp', size: 100_000 },
        ],
        [
            'an image of unknown size',
            { mediaType: 'image', mimeType: 'image/png' },
        ],
        ['a video', { mediaType: 'video', mimeType: 'video/mp4', size: 100 }],
    ])('sends %s as its link instead', async (_label, content) => {
        const post = jest.fn().mockResolvedValue(ok);
        const a = makeAdapter({ axiosRef: { post } });

        await a.sendMessage(
            account,
            'S',
            media({ url: 'https://cdn/menu.pdf', ...content })
        );

        expect(post).toHaveBeenCalledTimes(1);
        expect(post.mock.calls[0][1].message).toEqual({
            text: 'Menu.pdf\nhttps://cdn/menu.pdf',
        });
    });
});

describe('ZaloPlatformAdapter.fetchSenderProfile', () => {
    it('maps the Zalo profile response', async () => {
        const get = jest.fn().mockResolvedValue({
            data: {
                error: 0,
                data: {
                    user_id: 'S',
                    display_name: 'Alice',
                    avatar: 'http://a',
                },
            },
        });
        const a = makeAdapter({ axiosRef: { get } });

        const profile = await a.fetchSenderProfile(account, 'S');

        expect(profile).toMatchObject({
            id: 'S',
            name: 'Alice',
            avatar: 'http://a',
        });
        expect(get).toHaveBeenCalledWith(
            expect.stringContaining('/getprofile'),
            {
                params: { data: JSON.stringify({ user_id: 'S' }) },
                headers: { access_token: 'TOKEN' },
            }
        );
    });

    it('returns a stub { id } and logs on error instead of throwing', async () => {
        const get = jest.fn().mockRejectedValue(new Error('network down'));
        const a = makeAdapter({ axiosRef: { get } });
        const warn = jest.spyOn((a as any).logger, 'warn').mockImplementation();

        const profile = await a.fetchSenderProfile(account, 'S');

        expect(profile).toEqual({ id: 'S' });
        expect(warn).toHaveBeenCalled();
    });
});
