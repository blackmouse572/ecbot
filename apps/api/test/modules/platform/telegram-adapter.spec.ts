import { TelegramPlatformAdapter } from '../../../src/modules/platform/adapters/telegram/telegram.platform-adapter';

const SECRET = 'validSecret_1234-ABCDEFGHIJKLMNOPQRSTUVWXYZabcde';

function makeAdapter(secret = SECRET) {
    const config = {
        get: (k: string) =>
            k === 'telegram.webhookSecretToken'
                ? secret
                : k === 'telegram.apiUrl'
                  ? 'https://api.telegram.org'
                  : undefined,
    };
    return new TelegramPlatformAdapter(
        config as any,
        { axiosRef: { get: jest.fn(), post: jest.fn() } } as any,
        { decryptToken: () => 'TOKEN' } as any
    );
}

// ─── verifySignature ─────────────────────────────────────────────────────────

describe('TelegramPlatformAdapter.verifySignature', () => {
    it('accepts a matching secret token', () => {
        const a = makeAdapter();
        expect(
            a.verifySignature('{}', {
                'x-telegram-bot-api-secret-token': SECRET,
            })
        ).toBe(true);
    });

    it('rejects a mismatched secret token', () => {
        const a = makeAdapter();
        expect(
            a.verifySignature('{}', {
                'x-telegram-bot-api-secret-token': 'wrong-token',
            })
        ).toBe(false);
    });

    it('rejects when header is missing', () => {
        const a = makeAdapter();
        expect(a.verifySignature('{}', {})).toBe(false);
    });

    it('rejects when TELEGRAM_WEBHOOK_SECRET_TOKEN is not configured', () => {
        const a = makeAdapter('');
        expect(
            a.verifySignature('{}', {
                'x-telegram-bot-api-secret-token': SECRET,
            })
        ).toBe(false);
    });

    it('rejects when secret has invalid format (spaces)', () => {
        const a = makeAdapter('invalid secret with spaces');
        expect(
            a.verifySignature('{}', {
                'x-telegram-bot-api-secret-token': 'invalid secret with spaces',
            })
        ).toBe(false);
    });

    it('accepts case-insensitive header name variant', () => {
        const a = makeAdapter();
        expect(
            a.verifySignature('{}', {
                'X-Telegram-Bot-Api-Secret-Token': SECRET,
            })
        ).toBe(true);
    });
});

// ─── parse ───────────────────────────────────────────────────────────────────

describe('TelegramPlatformAdapter.parse', () => {
    const a = makeAdapter();

    const msg = (overrides: object = {}) =>
        JSON.stringify({
            update_id: 1,
            message: {
                message_id: 42,
                from: { id: 123, first_name: 'Alice' },
                chat: { id: 123, type: 'private' },
                date: 1_700_000_000,
                text: 'Hello',
                ...overrides,
            },
        });

    it('normalizes a text message', () => {
        const [e] = a.parse(msg());
        expect(e).toMatchObject({
            kind: 'message',
            senderId: '123',
            recipientId: '123',
            externalMessageId: '42',
            text: 'Hello',
        });
        expect(e.timestamp).toBeInstanceOf(Date);
    });

    it('turns /start <code> into a referral and gives the bot a plain /start', () => {
        const [e] = a.parse(msg({ text: '/start nhom-telegram-khach-quen' }));
        expect(e).toMatchObject({
            kind: 'message',
            text: '/start',
            referral: { code: 'nhom-telegram-khach-quen', source: 'link' },
        });
    });

    it('lowercases the /start code and keeps one that is not ours as typed', () => {
        expect(a.parse(msg({ text: '/start To-Roi-Tet' }))[0].referral).toEqual(
            { code: 'to-roi-tet', source: 'link' }
        );
        const [other] = a.parse(msg({ text: '/start deep_link_1' }));
        expect(other.text).toBe('/start');
        expect(other.referral).toEqual({
            ref: 'deep_link_1',
            source: 'link',
        });
    });

    it('leaves a plain /start and other text without a referral', () => {
        expect(a.parse(msg({ text: '/start' }))[0].referral).toBeUndefined();
        const [spaced] = a.parse(msg({ text: '/start to roi tet' }));
        expect(spaced.text).toBe('/start to roi tet');
        expect(spaced.referral).toBeUndefined();
    });

    it('parses a photo message', () => {
        const [e] = a.parse(
            msg({
                text: undefined,
                caption: 'look',
                photo: [
                    { file_id: 'small', width: 90, height: 90, file_size: 1 },
                    {
                        file_id: 'large',
                        width: 800,
                        height: 800,
                        file_size: 100,
                    },
                ],
            })
        );
        expect(e.text).toBe('look');
        expect(e.attachments?.[0]).toMatchObject({ type: 'image' });
    });

    it('parses a sticker with its emoji, reading an animated one by its thumbnail', () => {
        const [still] = a.parse(
            msg({
                text: undefined,
                sticker: { file_id: 'stk', emoji: '👍' },
            })
        );
        expect(still.attachments).toEqual([
            {
                type: 'sticker',
                emoji: '👍',
                raw: { file_id: 'stk', emoji: '👍' },
            },
        ]);
        const [animated] = a.parse(
            msg({
                text: undefined,
                sticker: {
                    file_id: 'tgs',
                    emoji: '😂',
                    is_animated: true,
                    thumbnail: { file_id: 'thumb' },
                },
            })
        );
        expect(animated.attachments?.[0]).toMatchObject({
            type: 'sticker',
            emoji: '😂',
            raw: { file_id: 'thumb' },
        });
    });

    it('keeps the id of the message a reply answers', () => {
        const [e] = a.parse(
            msg({ reply_to_message: { message_id: 40, text: 'giá?' } })
        );
        expect(e.replyTo).toEqual({ kind: 'message', externalMessageId: '40' });
    });

    it('parses a callback_query (inline button)', () => {
        const body = JSON.stringify({
            update_id: 2,
            callback_query: {
                id: 'cb1',
                from: { id: 456, first_name: 'Bob' },
                data: 'action_data',
                message: {
                    message_id: 10,
                    chat: { id: 456, type: 'private' },
                    date: 1_700_000_001,
                },
            },
        });
        const [e] = a.parse(body);
        expect(e.kind).toBe('postback');
        expect(e.senderId).toBe('456');
        expect(e.text).toBe('action_data');
        expect(e.externalMessageId).toBe('cb1');
    });

    it('parses edited_message as kind=unknown', () => {
        const body = JSON.stringify({
            update_id: 3,
            edited_message: {
                message_id: 99,
                from: { id: 789 },
                chat: { id: 789, type: 'private' },
                date: 1_700_000_002,
                text: 'edited',
            },
        });
        const [e] = a.parse(body);
        expect(e.kind).toBe('unknown');
        expect(e.text).toBe('edited');
    });

    it('returns [] for invalid JSON', () => {
        expect(a.parse('not json')).toEqual([]);
    });

    it('returns [] for non-object JSON', () => {
        expect(a.parse('"string"')).toEqual([]);
        expect(a.parse('null')).toEqual([]);
        expect(a.parse('42')).toEqual([]);
    });

    const membership = (chat: object, member: object) =>
        JSON.stringify({
            update_id: 77,
            my_chat_member: {
                chat,
                from: { id: 5, first_name: 'Owner' },
                date: 1_700_000_100,
                old_chat_member: { status: 'left' },
                new_chat_member: { user: { id: 9, is_bot: true }, ...member },
            },
        });

    it('reports a channel where the bot was made an admin that can post', () => {
        const [event] = a.parse(
            membership(
                {
                    id: -1001,
                    type: 'channel',
                    title: 'Lumi Deals',
                    username: 'lumideals',
                },
                { status: 'administrator', can_post_messages: true }
            )
        );
        expect(event).toMatchObject({
            kind: 'channel_admin',
            externalMessageId: 'my_chat_member:77',
            timestamp: new Date(1_700_000_100 * 1000),
            channel: {
                id: '-1001',
                title: 'Lumi Deals',
                username: 'lumideals',
                canPost: true,
            },
        });
    });

    it.each([
        [{ status: 'administrator', can_post_messages: false }],
        [{ status: 'left' }],
        [{ status: 'kicked' }],
    ])(
        'a channel the bot can no longer post in reports canPost false (%o)',
        member => {
            const [event] = a.parse(
                membership(
                    { id: -1001, type: 'channel', title: 'Lumi' },
                    member
                )
            );
            expect(event.channel).toMatchObject({
                id: '-1001',
                canPost: false,
            });
        }
    );

    it('ignores the bot being added to a group or a private chat', () => {
        expect(
            a.parse(
                membership(
                    { id: -5, type: 'supergroup', title: 'Team' },
                    { status: 'administrator', can_post_messages: true }
                )
            )
        ).toEqual([]);
    });

    it('scopes the dedupe key of a message to its chat', () => {
        // Telegram numbers messages per chat: two customers both send #42.
        const [alice] = a.parse(msg());
        const [bob] = a.parse(
            msg({ from: { id: 456 }, chat: { id: 456, type: 'private' } })
        );
        expect(alice.externalMessageId).toBe('42');
        expect(bob.externalMessageId).toBe('42');
        expect(alice.dedupeKey).not.toBe(bob.dedupeKey);
    });

    describe('message_reaction', () => {
        const reaction = (
            oldEmojis: string[],
            newEmojis: string[],
            date = 1_700_000_200
        ) =>
            a.parse(
                JSON.stringify({
                    update_id: 9,
                    message_reaction: {
                        chat: { id: 123, type: 'private' },
                        message_id: 42,
                        user: { id: 123, first_name: 'Alice' },
                        date,
                        old_reaction: oldEmojis.map(emoji => ({
                            type: 'emoji',
                            emoji,
                        })),
                        new_reaction: newEmojis.map(emoji => ({
                            type: 'emoji',
                            emoji,
                        })),
                    },
                })
            )[0];

        it('reads a new reaction, keyed apart from the message', () => {
            const e = reaction([], ['👍']);
            expect(e.reaction).toEqual({
                emoji: '👍',
                messageId: '42',
                action: 'react',
            });
            expect(e.externalMessageId).not.toBe('42');
        });

        it('scopes a reaction to its chat and reactor, for the bot to scope', () => {
            const e = reaction([], ['👍']);
            expect(e.dedupeKey).toContain('chat:123');
            expect(e.dedupeKey).toContain(':123:');
        });

        it('reads a removed reaction as unreact, keyed apart from the react', () => {
            const react = reaction([], ['👍']);
            const unreact = reaction(['👍'], []);
            expect(unreact.reaction?.action).toBe('unreact');
            expect(unreact.dedupeKey).not.toBe(react.dedupeKey);
        });
    });

    it('returns [] for unknown update types (e.g. channel_post)', () => {
        const body = JSON.stringify({ update_id: 4, channel_post: {} });
        expect(a.parse(body)).toEqual([]);
    });
});

// ─── doReact ─────────────────────────────────────────────────────────────────

describe('TelegramPlatformAdapter.doReact', () => {
    const config = {
        get: (k: string) =>
            k === 'telegram.apiUrl' ? 'https://api.telegram.org' : undefined,
    };

    const build = () => {
        const post = jest.fn().mockResolvedValue({ data: { ok: true } });
        const adapter = new TelegramPlatformAdapter(
            config as any,
            { axiosRef: { get: jest.fn(), post } } as any,
            { decryptToken: () => 'TOKEN' } as any
        );
        return { adapter, post };
    };

    it('calls setMessageReaction with an emoji reaction for react', async () => {
        const { adapter, post } = build();
        await adapter.addReaction(
            { accessToken: 'e' } as any,
            '123',
            '42',
            '👍',
            'react'
        );
        expect(post).toHaveBeenCalledWith(
            expect.stringContaining('/setMessageReaction'),
            {
                chat_id: '123',
                message_id: 42,
                reaction: [{ type: 'emoji', emoji: '👍' }],
            }
        );
    });

    it('calls setMessageReaction with an empty reaction array for unreact', async () => {
        const { adapter, post } = build();
        await adapter.addReaction(
            { accessToken: 'e' } as any,
            '123',
            '42',
            '👍',
            'unreact'
        );
        expect(post).toHaveBeenCalledWith(
            expect.stringContaining('/setMessageReaction'),
            {
                chat_id: '123',
                message_id: 42,
                reaction: [],
            }
        );
    });
});

describe('TelegramPlatformAdapter reply-to', () => {
    const build = () => {
        const post = jest.fn().mockResolvedValue({
            data: { ok: true, result: { message_id: 99 } },
        });
        const adapter = new TelegramPlatformAdapter(
            {
                get: (k: string) =>
                    k === 'telegram.apiUrl'
                        ? 'https://api.telegram.org'
                        : undefined,
            } as any,
            { axiosRef: { get: jest.fn(), post } } as any,
            { decryptToken: () => 'TOKEN' } as any
        );
        return { adapter, post };
    };

    it('quotes the message with reply_parameters, still sending if it is gone', async () => {
        const { adapter, post } = build();
        await adapter.sendMessage({ accessToken: 'e' } as any, '123', {
            content: { kind: 'text', text: 'hi' },
            fallbackText: 'hi',
            replyToExternalId: '42',
        });
        expect(post).toHaveBeenCalledWith(
            expect.stringContaining('/sendMessage'),
            {
                chat_id: '123',
                text: 'hi',
                reply_parameters: {
                    message_id: 42,
                    allow_sending_without_reply: true,
                },
            }
        );
    });

    it('quotes a photo the same way', async () => {
        const { adapter, post } = build();
        await adapter.sendMessage({ accessToken: 'e' } as any, '123', {
            content: {
                kind: 'media',
                url: 'https://x/a.jpg',
                mediaType: 'image',
            },
            fallbackText: '',
            replyToExternalId: '42',
        });
        expect(post.mock.calls[0][1].reply_parameters).toEqual({
            message_id: 42,
            allow_sending_without_reply: true,
        });
    });
});
