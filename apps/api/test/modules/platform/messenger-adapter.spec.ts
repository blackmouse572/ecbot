import { Logger } from '@nestjs/common';
import { createHmac } from 'crypto';
import { MessengerPlatformAdapter } from '../../../src/modules/platform/adapters/messenger/messenger.platform-adapter';

const APP_SECRET = 'sekret';
const config = {
    get: (k: string) =>
        k === 'facebook.appSecret'
            ? APP_SECRET
            : k === 'facebook.webhookSecret'
              ? 'vtoken'
              : undefined,
};

function makeAdapter(
    http: any = { axiosRef: { post: jest.fn(), get: jest.fn() } }
) {
    return new MessengerPlatformAdapter(
        config as any,
        http as any,
        { decryptToken: () => 'TOKEN' } as any
    );
}

const sign = (body: string) =>
    'sha256=' +
    createHmac('sha256', APP_SECRET).update(body, 'utf8').digest('hex');

describe('MessengerPlatformAdapter.verifyChallenge', () => {
    const makeReq = (params: Record<string, string>) =>
        new Request(
            `https://x/webhooks/messenger?${new URLSearchParams(params).toString()}`
        );

    it('returns 200 with the echoed challenge when the token matches', async () => {
        const a = makeAdapter();
        const res = a.verifyChallenge(
            makeReq({
                'hub.mode': 'subscribe',
                'hub.verify_token': 'vtoken',
                'hub.challenge': '123456',
            })
        );
        expect(res?.status).toBe(200);
        expect(await res?.text()).toBe('123456');
    });

    it('returns 403 when the token does not match', () => {
        const a = makeAdapter();
        const res = a.verifyChallenge(
            makeReq({
                'hub.mode': 'subscribe',
                'hub.verify_token': 'wrong',
                'hub.challenge': '123456',
            })
        );
        expect(res?.status).toBe(403);
    });

    it('returns 403 when the token has a different length than expected', () => {
        const a = makeAdapter();
        const res = a.verifyChallenge(
            makeReq({
                'hub.mode': 'subscribe',
                'hub.verify_token': 'v',
                'hub.challenge': '123456',
            })
        );
        expect(res?.status).toBe(403);
    });

    it('returns 403 when hub.mode is not subscribe', () => {
        const a = makeAdapter();
        const res = a.verifyChallenge(
            makeReq({
                'hub.mode': 'unsubscribe',
                'hub.verify_token': 'vtoken',
                'hub.challenge': '123456',
            })
        );
        expect(res?.status).toBe(403);
    });

    it('returns null for non-GET requests', () => {
        const a = makeAdapter();
        const req = new Request('https://x/webhooks/messenger', {
            method: 'POST',
        });
        expect(a.verifyChallenge(req)).toBeNull();
    });
});

describe('MessengerPlatformAdapter.verifySignature', () => {
    it('accepts a correct signature', () => {
        const a = makeAdapter();
        const body = '{"x":1}';
        expect(
            a.verifySignature(body, { 'x-hub-signature-256': sign(body) })
        ).toBe(true);
    });
    it('rejects a tampered body', () => {
        const a = makeAdapter();
        expect(
            a.verifySignature('{"x":2}', {
                'x-hub-signature-256': sign('{"x":1}'),
            })
        ).toBe(false);
    });
});

describe('MessengerPlatformAdapter.parse', () => {
    const wrap = (event: any) =>
        JSON.stringify({
            object: 'page',
            entry: [{ id: 'PAGE', time: 1, messaging: [event] }],
        });

    it('normalizes a text message', () => {
        const a = makeAdapter();
        const [e] = a.parse(
            wrap({
                sender: { id: 'S' },
                recipient: { id: 'PAGE' },
                timestamp: 1,
                message: { mid: 'm1', text: 'hi' },
            })
        );
        expect(e).toMatchObject({
            kind: 'message',
            accountKey: 'PAGE',
            senderId: 'S',
            text: 'hi',
            externalMessageId: 'm1',
        });
    });

    it('normalizes a postback into action', () => {
        const a = makeAdapter();
        const [e] = a.parse(
            wrap({
                sender: { id: 'S' },
                recipient: { id: 'PAGE' },
                timestamp: 1,
                postback: {
                    mid: 'm2',
                    title: 'Yes',
                    payload: JSON.stringify({ id: 'confirm', value: 'o1' }),
                },
            })
        );
        expect(e.kind).toBe('postback');
        expect(e.action).toEqual({ id: 'confirm', value: 'o1' });
    });

    it('normalizes a quick_reply into action', () => {
        const a = makeAdapter();
        // Brief had a typo (missing closing brace for outer wrap arg) — fixed here
        const [e] = a.parse(
            wrap({
                sender: { id: 'S' },
                recipient: { id: 'PAGE' },
                timestamp: 1,
                message: {
                    mid: 'm3',
                    text: 'Yes',
                    quick_reply: {
                        payload: JSON.stringify({ id: 'q', value: 'v' }),
                    },
                },
            })
        );
        expect(e.action).toEqual({ id: 'q', value: 'v' });
    });

    it('normalizes a reaction', () => {
        const a = makeAdapter();
        const [e] = a.parse(
            wrap({
                sender: { id: 'S' },
                recipient: { id: 'PAGE' },
                timestamp: 1,
                reaction: {
                    mid: 'm4',
                    emoji: '❤',
                    reaction: 'love',
                    action: 'react',
                },
            })
        );
        expect(e.kind).toBe('reaction');
        expect(e.reaction).toEqual({
            emoji: '❤',
            messageId: 'm4',
            action: 'react',
        });
    });

    it('keeps the watermark and mids of delivery and read receipts', () => {
        const a = makeAdapter();
        const at = (extra: object) =>
            a.parse(
                wrap({
                    sender: { id: 'S' },
                    recipient: { id: 'PAGE' },
                    timestamp: 9,
                    ...extra,
                })
            )[0];
        const delivered = at({ delivery: { mids: ['m1'], watermark: 1000 } });
        const read = at({ read: { watermark: 2000 } });
        expect(delivered.kind).toBe('delivery');
        expect(delivered.receipt).toEqual({
            at: new Date(1000),
            externalMessageIds: ['m1'],
        });
        expect(read.kind).toBe('read');
        expect(read.receipt).toEqual({
            at: new Date(2000),
            externalMessageIds: undefined,
        });
        expect(read.senderId).toBe('S');
    });

    it('keys each reaction event apart from the message it reacts to', () => {
        const a = makeAdapter();
        const reaction = (action: string, timestamp: number) =>
            a.parse(
                wrap({
                    sender: { id: 'S' },
                    recipient: { id: 'PAGE' },
                    timestamp,
                    reaction: { mid: 'm4', emoji: '❤', action },
                })
            )[0];
        const react = reaction('react', 1);
        const unreact = reaction('unreact', 2);
        // The message itself already claimed 'm4': a reaction keyed on it
        // would be dropped as a repeat, and so would the unreact after it.
        expect(react.externalMessageId).not.toBe('m4');
        expect(unreact.externalMessageId).not.toBe(react.externalMessageId);
        expect(react.externalMessageId).toContain('S');
        expect(unreact.reaction).toEqual({
            emoji: '❤',
            messageId: 'm4',
            action: 'unreact',
        });
    });

    it('normalizes attachments', () => {
        const a = makeAdapter();
        const [e] = a.parse(
            wrap({
                sender: { id: 'S' },
                recipient: { id: 'PAGE' },
                timestamp: 1,
                message: {
                    mid: 'm5',
                    attachments: [
                        { type: 'image', payload: { url: 'http://img' } },
                    ],
                },
            })
        );
        expect(e.attachments).toEqual([
            {
                type: 'image',
                url: 'http://img',
                raw: { type: 'image', payload: { url: 'http://img' } },
            },
        ]);
    });

    it('normalizes an audio attachment', () => {
        const a = makeAdapter();
        const [e] = a.parse(
            wrap({
                sender: { id: 'S' },
                recipient: { id: 'PAGE' },
                timestamp: 1,
                message: {
                    mid: 'm6',
                    attachments: [
                        { type: 'audio', payload: { url: 'http://audio' } },
                    ],
                },
            })
        );
        expect(e.attachments).toEqual([
            {
                type: 'audio',
                url: 'http://audio',
                raw: { type: 'audio', payload: { url: 'http://audio' } },
            },
        ]);
    });

    it('reads an image with a sticker id as a sticker', () => {
        const [e] = makeAdapter().parse(
            wrap({
                sender: { id: 'S' },
                recipient: { id: 'PAGE' },
                timestamp: 1,
                message: {
                    mid: 'm7',
                    attachments: [
                        {
                            type: 'image',
                            payload: {
                                url: 'http://like',
                                sticker_id: 369239263222822,
                            },
                        },
                    ],
                },
            })
        );
        expect(e.attachments?.map(a => [a.type, a.url])).toEqual([
            ['sticker', 'http://like'],
        ]);
    });

    it('keeps the id of the message a quoted reply answers', () => {
        const [e] = makeAdapter().parse(
            wrap({
                sender: { id: 'S' },
                recipient: { id: 'PAGE' },
                timestamp: 1,
                message: {
                    mid: 'm8',
                    text: 'cái này còn không?',
                    reply_to: { mid: 'm-quoted' },
                },
            })
        );
        expect(e.replyTo).toEqual({
            kind: 'message',
            externalMessageId: 'm-quoted',
        });
    });

    describe('referral', () => {
        const from = {
            sender: { id: 'S' },
            recipient: { id: 'PAGE' },
            timestamp: 1,
        };

        it('reads the m.me ref on Get Started', () => {
            const [e] = makeAdapter().parse(
                wrap({
                    ...from,
                    postback: {
                        mid: 'm3',
                        title: 'Get Started',
                        payload: 'GET_STARTED',
                        referral: {
                            ref: 'to-roi-tet',
                            source: 'SHORTLINK',
                            type: 'OPEN_THREAD',
                        },
                    },
                })
            );
            expect(e.referral).toEqual({ code: 'to-roi-tet', source: 'link' });
        });

        it('reads a standalone messaging_referrals event from an existing chat', () => {
            const [e] = makeAdapter().parse(
                wrap({
                    ...from,
                    referral: {
                        ref: 'to-roi-tet-linh-dan',
                        source: 'SHORTLINK',
                        type: 'OPEN_THREAD',
                    },
                })
            );
            expect(e).toMatchObject({
                kind: 'referral',
                senderId: 'S',
                externalMessageId: 'referral:S:1',
                referral: { code: 'to-roi-tet-linh-dan', source: 'link' },
            });
        });

        it('gives a standalone referral without a time no id, so it is not deduped as one', () => {
            const [e] = makeAdapter().parse(
                wrap({
                    sender: { id: 'S' },
                    recipient: { id: 'PAGE' },
                    referral: {
                        ref: 'to-roi-tet',
                        source: 'SHORTLINK',
                        type: 'OPEN_THREAD',
                    },
                })
            );
            expect(e.kind).toBe('referral');
            expect(e.externalMessageId).toBeUndefined();
        });

        it('marks a click-to-Messenger ad with its ad id', () => {
            const [e] = makeAdapter().parse(
                wrap({
                    ...from,
                    referral: {
                        ad_id: '6045',
                        source: 'ADS',
                        type: 'OPEN_THREAD',
                    },
                })
            );
            expect(e.referral).toEqual({ source: 'ad', adId: '6045' });
        });

        it('reads what a click-to-Messenger ad showed', () => {
            const [e] = makeAdapter().parse(
                wrap({
                    ...from,
                    message: {
                        mid: 'm6',
                        text: 'giá sao shop',
                        referral: {
                            ad_id: '6045',
                            source: 'ADS',
                            type: 'OPEN_THREAD',
                            ads_context_data: {
                                ad_title: 'Hộp quà Tết 2027',
                                photo_url: 'https://cdn/ad.jpg',
                                post_id: '111_222',
                            },
                        },
                    },
                })
            );
            expect(e.referral).toEqual({
                source: 'ad',
                adId: '6045',
                ad: {
                    title: 'Hộp quà Tết 2027',
                    photoUrl: 'https://cdn/ad.jpg',
                    postId: '111_222',
                },
            });
        });

        it('lowercases a hand-typed ref and keeps one that is not our code as typed', () => {
            const ref = (value: string) =>
                makeAdapter().parse(
                    wrap({
                        ...from,
                        message: {
                            mid: 'm5',
                            text: 'hi',
                            referral: { ref: value, source: 'SHORTLINK' },
                        },
                    })
                )[0].referral;

            expect(ref('To-Roi-Tet')).toEqual({
                code: 'to-roi-tet',
                source: 'link',
            });
            expect(ref('summer sale!')).toEqual({
                ref: 'summer sale!',
                source: 'link',
            });
        });

        it('has no referral on an ordinary message', () => {
            const [e] = makeAdapter().parse(
                wrap({ ...from, message: { mid: 'm4', text: 'hi' } })
            );
            expect(e.referral).toBeUndefined();
        });
    });

    it('returns [] for parse("null") without throwing', () => {
        const a = makeAdapter();
        expect(a.parse('null')).toEqual([]);
    });

    it('returns [] for parse("123") without throwing', () => {
        const a = makeAdapter();
        expect(a.parse('123')).toEqual([]);
    });

    // One callback URL per Meta product: a product pointed at the Messenger
    // slug lands here, where its envelope parses into nothing.
    describe('payload from another Meta product', () => {
        const parseAs = (object: string) => {
            const warn = jest
                .spyOn(Logger.prototype, 'warn')
                .mockImplementation();
            const events = makeAdapter().parse(
                JSON.stringify({ object, entry: [{ id: 'X', time: 1 }] })
            );
            const message = warn.mock.calls[0]?.[0] as string;
            warn.mockRestore();
            return { events, message };
        };

        it('names /webhooks/instagram for an Instagram payload', () => {
            const { events, message } = parseAs('instagram');

            expect(events).toEqual([]);
            expect(message).toContain('/webhooks/instagram');
        });

        it('names /webhooks/threads for a Threads payload', () => {
            const { events, message } = parseAs('threads');

            expect(events).toEqual([]);
            expect(message).toContain('/webhooks/threads');
        });

        it('names /webhooks/whatsapp for a WhatsApp payload', () => {
            const { events, message } = parseAs('whatsapp_business_account');

            expect(events).toEqual([]);
            expect(message).toContain('/webhooks/whatsapp');
        });

        it('still warns, without suggesting a slug, for an object it does not know', () => {
            const { events, message } = parseAs('something_else');

            expect(events).toEqual([]);
            expect(message).toContain('something_else');
        });

        it('says nothing about a Messenger payload, which is what this slug serves', () => {
            const warn = jest
                .spyOn(Logger.prototype, 'warn')
                .mockImplementation();

            const events = makeAdapter().parse(
                wrap({
                    sender: { id: 'S' },
                    recipient: { id: 'PAGE' },
                    timestamp: 1,
                    message: { mid: 'm1', text: 'hi' },
                })
            );

            expect(events).toHaveLength(1);
            expect(warn).not.toHaveBeenCalled();
            warn.mockRestore();
        });
    });
});

describe('MessengerPlatformAdapter.doSend rendering', () => {
    it('sends plain text unchanged (parity)', async () => {
        const post = jest.fn().mockResolvedValue({ data: { message_id: 'x' } });
        const a = makeAdapter({ axiosRef: { post } });
        await a.sendMessage({ accessToken: 'e' } as any, 'S', {
            content: { kind: 'text', text: 'hi' },
            fallbackText: 'hi',
        });
        expect(post).toHaveBeenCalledWith(
            expect.stringContaining('/me/messages'),
            {
                recipient: { id: 'S' },
                message: { text: 'hi' },
                messaging_type: 'RESPONSE',
            },
            { params: { access_token: 'TOKEN' } }
        );
    });

    it('renders quick replies', async () => {
        const post = jest.fn().mockResolvedValue({ data: { message_id: 'x' } });
        const a = makeAdapter({ axiosRef: { post } });
        await a.sendMessage({ accessToken: 'e' } as any, 'S', {
            content: { kind: 'text', text: 'pick' },
            quickReplies: [{ id: 'q', label: 'One', value: 'v' }],
            fallbackText: 'pick',
        });
        const body = post.mock.calls[0][1];
        expect(body.message.quick_replies).toEqual([
            {
                content_type: 'text',
                title: 'One',
                payload: JSON.stringify({ id: 'q', value: 'v' }),
            },
        ]);
    });

    it('renders a card as a generic template with buttons', async () => {
        const post = jest.fn().mockResolvedValue({ data: { message_id: 'x' } });
        const a = makeAdapter({ axiosRef: { post } });
        await a.sendMessage({ accessToken: 'e' } as any, 'S', {
            content: {
                kind: 'card',
                card: {
                    title: 'T',
                    subtitle: 'S',
                    imageUrl: 'http://i',
                    buttons: [
                        { kind: 'postback', id: 'a', label: 'Yes', value: 'y' },
                        { kind: 'link', label: 'Site', url: 'http://x' },
                    ],
                },
            },
            fallbackText: 'T',
        });
        const el = post.mock.calls[0][1].message.attachment.payload.elements[0];
        expect(el).toMatchObject({
            title: 'T',
            subtitle: 'S',
            image_url: 'http://i',
        });
        expect(el.buttons).toEqual([
            {
                type: 'postback',
                title: 'Yes',
                payload: JSON.stringify({ id: 'a', value: 'y' }),
            },
            { type: 'web_url', title: 'Site', url: 'http://x' },
        ]);
    });

    it('renders a text-only card as a button template, cut to 640', async () => {
        const post = jest.fn().mockResolvedValue({ data: { message_id: 'x' } });
        const a = makeAdapter({ axiosRef: { post } });
        await a.sendMessage({ accessToken: 'e' } as any, 'S', {
            content: {
                kind: 'card',
                card: {
                    body: 'Ưu đãi '.repeat(120),
                    buttons: [
                        { kind: 'link', label: 'Xem', url: 'https://shop/a' },
                        {
                            kind: 'postback',
                            id: 'f',
                            label: 'Nhận mã',
                            value: 'v',
                        },
                    ],
                },
            },
            fallbackText: 'Ưu đãi',
        });
        const tpl = post.mock.calls[0][1].message.attachment.payload;
        expect(tpl.template_type).toBe('button');
        expect([...tpl.text].length).toBeLessThanOrEqual(640);
        expect(tpl.buttons).toEqual([
            { type: 'web_url', title: 'Xem', url: 'https://shop/a' },
            {
                type: 'postback',
                title: 'Nhận mã',
                payload: JSON.stringify({ id: 'f', value: 'v' }),
            },
        ]);
    });

    it('card with no buttons omits buttons key', async () => {
        const post = jest.fn().mockResolvedValue({ data: { message_id: 'x' } });
        const a = makeAdapter({ axiosRef: { post } });
        await a.sendMessage({ accessToken: 'e' } as any, 'S', {
            content: {
                kind: 'card',
                card: {
                    title: 'No Buttons',
                    body: 'desc',
                },
            },
            fallbackText: 'No Buttons',
        });
        const el = post.mock.calls[0][1].message.attachment.payload.elements[0];
        expect(el.buttons).toBeUndefined();
    });

    it('caps quick replies at 13', async () => {
        const post = jest.fn().mockResolvedValue({ data: { message_id: 'x' } });
        const a = makeAdapter({ axiosRef: { post } });
        const qrs = Array.from({ length: 15 }, (_, i) => ({
            id: `q${i}`,
            label: `Label ${i}`,
            value: `v${i}`,
        }));
        await a.sendMessage({ accessToken: 'e' } as any, 'S', {
            content: { kind: 'text', text: 'pick' },
            quickReplies: qrs,
            fallbackText: 'pick',
        });
        const body = post.mock.calls[0][1];
        expect(body.message.quick_replies).toHaveLength(13);
    });
});

describe('MessengerPlatformAdapter.doReact', () => {
    it('sends a react sender_action with message_id + reaction payload', async () => {
        const post = jest.fn().mockResolvedValue({ data: {} });
        const a = makeAdapter({ axiosRef: { post } });
        await a.addReaction(
            { accessToken: 'e' } as any,
            'S',
            'mid.1',
            '❤',
            'react'
        );
        expect(post).toHaveBeenCalledWith(
            expect.stringContaining('/me/messages'),
            {
                recipient: { id: 'S' },
                sender_action: 'react',
                payload: { message_id: 'mid.1', reaction: '❤' },
            },
            { params: { access_token: 'TOKEN' } }
        );
    });

    it('sends an unreact sender_action with only message_id in the payload', async () => {
        const post = jest.fn().mockResolvedValue({ data: {} });
        const a = makeAdapter({ axiosRef: { post } });
        await a.addReaction(
            { accessToken: 'e' } as any,
            'S',
            'mid.1',
            '❤',
            'unreact'
        );
        expect(post).toHaveBeenCalledWith(
            expect.stringContaining('/me/messages'),
            {
                recipient: { id: 'S' },
                sender_action: 'unreact',
                payload: { message_id: 'mid.1' },
            },
            { params: { access_token: 'TOKEN' } }
        );
    });

    it('surfaces the platform error body instead of a bare AxiosError', async () => {
        const post = jest.fn().mockRejectedValue({
            isAxiosError: true,
            message: 'Request failed with status code 400',
            response: {
                status: 400,
                data: {
                    error: {
                        message: '(#100) Cannot react to this message',
                        code: 100,
                    },
                },
            },
        });
        const a = makeAdapter({ axiosRef: { post } });
        await expect(
            a.addReaction(
                { accessToken: 'e' } as any,
                'S',
                'mid.1',
                '❤',
                'react'
            )
        ).rejects.toMatchObject({
            status: 502,
            response: {
                message: expect.stringContaining(
                    '(#100) Cannot react to this message'
                ),
                platformError: {
                    error: { message: expect.any(String), code: 100 },
                },
            },
        });
    });
});

describe('MessengerPlatformAdapter reply-to', () => {
    it('quotes the message with a top-level reply_to', async () => {
        const post = jest.fn().mockResolvedValue({ data: { message_id: 'x' } });
        const a = makeAdapter({ axiosRef: { post } });
        await a.sendMessage({ accessToken: 'e' } as any, 'S', {
            content: { kind: 'text', text: 'hi' },
            fallbackText: 'hi',
            replyToExternalId: 'm_quoted',
        });
        expect(post.mock.calls[0][1]).toEqual({
            recipient: { id: 'S' },
            message: { text: 'hi' },
            messaging_type: 'RESPONSE',
            reply_to: { mid: 'm_quoted' },
        });
    });
});
