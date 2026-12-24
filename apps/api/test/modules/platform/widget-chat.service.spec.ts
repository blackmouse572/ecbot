import { ENUM_CUSTOMER_ARRIVAL_KIND } from '@app/modules/customer/enums/customer-arrival.enum';
import { optOutReplyText } from 'src/modules/customer/utils/customer-marketing-opt-out.util';
import { memoryStub } from '../../helpers/memory-stub';
import { TurnContextService } from '@app/modules/platform/services/turn-context.service';
import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import {
    ENUM_MESSAGE_AUTHOR,
    ENUM_MESSAGE_DIRECTION,
} from '../../../src/modules/conversation/enums/message.enum';
import { WidgetChatService } from '../../../src/modules/platform/services/widget-chat.service';
import { ENUM_CONVERSATION_STATUS } from '../../../src/modules/conversation/enums/conversation.enum';

const account = {
    id: 'acc-1',
    externalId: 'widget-key-1',
    type: ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET,
    chatbot: {
        id: 'cb-1',
        modelProvider: 'openrouter',
        modelTextName: 'gpt-4o-mini',
        fallbackMessage: 'Sorry, I cannot answer right now.',
    },
    workspace: { id: 'ws-1' },
} as any;

function setup(overrides: Record<string, any> = {}) {
    const conversation = {
        id: 'conv-1',
        botEnabled: true,
        ...(overrides.conversation ?? {}),
    };

    const customerService = {
        resolveContactPoint: jest.fn(async () => ({
            contactPoint: { id: 'cp-1' },
            customerId: 'cust-1',
            created: true,
        })),
    };
    const conversationService = {
        findOrCreate: jest.fn(async () => conversation),
        touchLastMessage: jest.fn(async () => {}),
        detectHandoffKeywords: jest.fn(() => overrides.handoffMatch ?? null),
        triggerHandoff: jest.fn(async () => {}),
        reopenIfResolved: jest.fn(async (_c: any) => {}),
    };
    const handoffIntent = {
        wantsPerson: jest.fn(async () => overrides.wantsPerson ?? false),
    };
    const messageRepository = {
        upsertByExternalId: jest.fn(async () => ({ id: 'msg-in' })),
        findOne: jest.fn(async () => null),
        findNewest: jest.fn(async () => []),
        insertPendingOutbound: jest.fn(async () => ({ id: 'msg-out' })),
        markOutboundSent: jest.fn(async () => {}),
        ...(overrides.messageRepository ?? {}),
    };
    const chatbotAIService = {
        streamChat: jest.fn(async () => ({ pipe: jest.fn() })),
    };
    const sseStream = {
        pipe: jest.fn(async ({ onFinalize }: any) => {
            await onFinalize('the bot reply', []);
        }),
    };

    const messageMedia = {
        adopt: jest.fn(async () => [
            { type: 'image', key: 'conversations/conv-1/a.jpg', name: 'a.jpg' },
        ]),
    };
    const sessionService = {
        mediaFolder: jest.fn(() => 'widget-media/acc-1/abc'),
    };
    const customerMarketing = {
        recordInbound: jest.fn(async () => ({
            optedOut: overrides.optedOut ?? false,
        })),
        stopReplyText: jest.fn(async (_ws: string, chatbot: any) =>
            optOutReplyText(chatbot)
        ),
    };
    const attribution = {
        recordArrival: jest.fn(async () => ({ greeting: null })),
        isLive: jest.fn(async () => true),
    };
    const meter = {
        check: jest.fn().mockResolvedValue({ allowed: true }),
        record: jest.fn().mockResolvedValue(undefined),
    };
    // The real Turn context over the fake repository (widget visitors send
    // no images, so nothing is signed).
    const turnContext = new TurnContextService(
        messageRepository as any,
        { resolve: async (list: unknown[] = []) => list } as any,
        {} as any,
        memoryStub(messageRepository)
    );

    const briefs = { queue: jest.fn().mockResolvedValue(undefined) };
    const arrivals = { record: jest.fn().mockResolvedValue(null) };
    const service = new WidgetChatService(
        customerService as any,
        conversationService as any,
        messageRepository as any,
        chatbotAIService as any,
        sseStream as any,
        turnContext,
        handoffIntent as any,
        messageMedia as any,
        sessionService as any,
        customerMarketing as any,
        attribution as any,
        meter as any,
        briefs as any,
        arrivals as any
    );

    /** No meter at all — the public build, where metering is absent. */
    const unmetered = new WidgetChatService(
        customerService as any,
        conversationService as any,
        messageRepository as any,
        chatbotAIService as any,
        sseStream as any,
        turnContext,
        handoffIntent as any,
        messageMedia as any,
        sessionService as any,
        customerMarketing as any,
        attribution as any
    );

    return {
        service,
        unmetered,
        briefs,
        meter,
        customerService,
        conversationService,
        messageRepository,
        chatbotAIService,
        sseStream,
        conversation,
        handoffIntent,
        turnContext,
        messageMedia,
        customerMarketing,
        attribution,
        arrivals,
    };
}

const res = { write: jest.fn(), end: jest.fn(), setHeader: jest.fn() } as any;

const turn = {
    account,
    visitorId: 'visitor-7',
    text: 'do you ship to Da Nang?',
    messageId: 'wm-1',
};

describe('WidgetChatService.handleTurn', () => {
    it('resolves the visitor to a real contact point in the account workspace', async () => {
        const { service, customerService } = setup();

        await service.handleTurn(res, turn);

        expect(customerService.resolveContactPoint).toHaveBeenCalledWith({
            workspaceId: 'ws-1',
            platform: ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET,
            externalSenderId: 'visitor-7',
            createAnonymous: false,
        });
    });

    it('records the visitor as a customer when they arrive through a tracked link', async () => {
        const { service, customerService } = setup();

        await service.handleTurn(res, {
            ...turn,
            referral: { code: 'trang-khuyen-mai', source: 'link' },
        });

        expect(customerService.resolveContactPoint).toHaveBeenCalledWith(
            expect.objectContaining({ createAnonymous: true })
        );
    });

    it('does not record a visitor for a code that is not a live link', async () => {
        const { service, customerService, attribution } = setup();
        attribution.isLive.mockResolvedValueOnce(false);

        await service.handleTurn(res, {
            ...turn,
            referral: { code: 'khong-co', source: 'link' },
        });

        expect(attribution.isLive).toHaveBeenCalledWith('ws-1', 'khong-co');
        expect(customerService.resolveContactPoint).toHaveBeenCalledWith(
            expect.objectContaining({ createAnonymous: false })
        );
    });

    it('records the visitor who types the opt-out word, so it is kept', async () => {
        const { service, customerService } = setup();

        await service.handleTurn(res, { ...turn, text: 'Dừng' });

        expect(customerService.resolveContactPoint).toHaveBeenCalledWith(
            expect.objectContaining({ createAnonymous: true })
        );
    });

    it('records the page the visitor chats on and the site that sent them', async () => {
        const { service, arrivals } = setup();

        await service.handleTurn(res, {
            ...turn,
            visit: {
                host: 'lumicoffee.vn',
                page: '/banh-quy',
                referrer: 'www.google.com',
            },
        });

        expect(arrivals.record).toHaveBeenCalledWith(
            expect.objectContaining({
                workspaceId: 'ws-1',
                conversationId: 'conv-1',
                messageId: 'msg-in',
                signal: expect.objectContaining({
                    kind: ENUM_CUSTOMER_ARRIVAL_KIND.WEBSITE,
                    key: 'google:lumicoffee.vn/banh-quy',
                }),
            })
        );
    });

    it('counts a chat from an older widget.js with no visit as the website', async () => {
        const { service, arrivals } = setup();

        await service.handleTurn(res, turn);

        expect(arrivals.record).toHaveBeenCalledWith(
            expect.objectContaining({
                signal: undefined,
                fallback: expect.objectContaining({
                    kind: ENUM_CUSTOMER_ARRIVAL_KIND.WEBSITE,
                }),
            })
        );
    });

    it('persists the conversation keyed on chatbot, account and visitor', async () => {
        const { service, conversationService } = setup();

        await service.handleTurn(res, turn);

        expect(conversationService.findOrCreate).toHaveBeenCalledWith({
            chatbotId: 'cb-1',
            accountId: 'acc-1',
            senderId: 'visitor-7',
            contactPointId: 'cp-1',
        });
    });

    it('persists the inbound message idempotently on the caller message id', async () => {
        const { service, messageRepository } = setup();

        await service.handleTurn(res, turn);

        expect(messageRepository.upsertByExternalId).toHaveBeenCalledWith(
            'conv-1',
            'wm-1',
            expect.objectContaining({
                direction: ENUM_MESSAGE_DIRECTION.INBOUND,
                authorType: ENUM_MESSAGE_AUTHOR.USER,
                text: 'do you ship to Da Nang?',
            })
        );
    });

    it('feeds the AI history from Postgres, not an ephemeral cache', async () => {
        const { service, messageRepository, chatbotAIService } = setup({
            messageRepository: {
                findNewest: jest.fn(async () => [
                    {
                        direction: ENUM_MESSAGE_DIRECTION.INBOUND,
                        text: 'earlier question',
                    },
                    {
                        direction: ENUM_MESSAGE_DIRECTION.OUTBOUND,
                        text: 'earlier answer',
                    },
                    {
                        direction: ENUM_MESSAGE_DIRECTION.INBOUND,
                        id: 'msg-in', // the row upsertByExternalId saved
                        externalId: 'wm-1',
                        text: 'do you ship to Da Nang?',
                    },
                ]),
            },
        });

        await service.handleTurn(res, turn);

        expect(messageRepository.findNewest).toHaveBeenCalled();
        const [params] = chatbotAIService.streamChat.mock.calls[0] as any;
        expect(params.history).toEqual([
            { role: 'user', content: 'earlier question' },
            { role: 'assistant', content: 'earlier answer' },
        ]);
    });

    it('persists the bot reply once the stream finalizes', async () => {
        const { service, messageRepository } = setup();

        await service.handleTurn(res, turn);

        expect(messageRepository.insertPendingOutbound).toHaveBeenCalledWith(
            'conv-1',
            expect.any(String),
            expect.objectContaining({
                authorType: ENUM_MESSAGE_AUTHOR.BOT,
                text: 'the bot reply',
            })
        );
        expect(messageRepository.markOutboundSent).toHaveBeenCalled();
    });

    it('streams to the customer without the agent internals', async () => {
        const { service, sseStream } = setup();

        await service.handleTurn(res, turn);

        expect(sseStream.pipe).toHaveBeenCalledWith(
            expect.objectContaining({ audience: 'customer' })
        );
    });

    it('persists reply images as attachments', async () => {
        const { service, messageRepository, sseStream } = setup();
        sseStream.pipe.mockImplementationOnce(async ({ onFinalize }: any) => {
            await onFinalize('Mẫu này nè', [
                { url: 'https://cdn/s.jpg', kind: 'image' },
            ]);
        });

        await service.handleTurn(res, turn);

        expect(messageRepository.insertPendingOutbound).toHaveBeenCalledWith(
            'conv-1',
            expect.any(String),
            expect.objectContaining({
                text: 'Mẫu này nè',
                attachments: [{ type: 'image', url: 'https://cdn/s.jpg' }],
            })
        );
    });

    it('persists the visitor message but generates nothing when the bot is paused', async () => {
        const { service, chatbotAIService, messageRepository } = setup({
            conversation: { botEnabled: false },
        });

        await service.handleTurn(res, turn);

        expect(messageRepository.upsertByExternalId).toHaveBeenCalled();
        expect(chatbotAIService.streamChat).not.toHaveBeenCalled();
        expect(messageRepository.insertPendingOutbound).not.toHaveBeenCalled();
    });

    it('refreshes the staff brief when a visitor writes while waiting for staff', async () => {
        const { service, briefs } = setup({
            conversation: { botEnabled: false, handoffAt: new Date() },
        });

        await service.handleTurn(res, turn);

        expect(briefs.queue).toHaveBeenCalledWith('conv-1', 'msg-in');
    });

    it('writes no brief when staff simply took the widget chat over', async () => {
        const { service, briefs } = setup({
            conversation: { botEnabled: false },
        });

        await service.handleTurn(res, turn);

        expect(briefs.queue).not.toHaveBeenCalled();
    });

    it('persists the visitor message but generates nothing when replies are paused on the channel', async () => {
        const { service, chatbotAIService, messageRepository } = setup();

        await service.handleTurn(res, {
            ...turn,
            account: { ...account, repliesPaused: true },
        });

        expect(messageRepository.upsertByExternalId).toHaveBeenCalled();
        expect(chatbotAIService.streamChat).not.toHaveBeenCalled();
    });

    // Like platform channels: after staff resolve, the next visitor message
    // reopens the conversation, so a later handoff shows as Needs staff.
    it('reopens a resolved conversation and answers', async () => {
        const { service, conversationService, conversation, chatbotAIService } =
            setup({
                conversation: {
                    status: ENUM_CONVERSATION_STATUS.RESOLVED,
                    botEnabled: false,
                },
            });
        // What the real service does to the caller's copy.
        conversationService.reopenIfResolved.mockImplementation(
            async (c: any) => {
                c.status = ENUM_CONVERSATION_STATUS.OPEN;
                c.botEnabled = true;
            }
        );

        await service.handleTurn(res, turn);

        expect(conversationService.reopenIfResolved).toHaveBeenCalledWith(
            conversation
        );
        expect(chatbotAIService.streamChat).toHaveBeenCalled();
    });

    it('rejects an account with no chatbot attached', async () => {
        const { service } = setup();

        await expect(
            service.handleTurn(res, {
                ...turn,
                account: { ...account, chatbot: undefined },
            })
        ).rejects.toThrow();
    });
});

describe('WidgetChatService token budget', () => {
    it('records the turn usage against the account workspace', async () => {
        const { service, meter, sseStream } = setup();
        sseStream.pipe.mockImplementation(async ({ onUsage }: any) => {
            await onUsage({
                inputTokens: 10,
                outputTokens: 5,
                totalTokens: 15,
            });
        });

        await service.handleTurn(res, turn);

        expect(meter.record).toHaveBeenCalledWith(
            expect.objectContaining({
                workspaceId: 'ws-1',
                chatbotId: 'cb-1',
                source: 'WIDGET',
                usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
            })
        );
    });

    // The visitor gets the fallback line over the same stream, and apps/ai is
    // never called — the point is to not burn tokens we cannot bill.
    it('streams the fallback message and skips the AI when the budget is spent', async () => {
        const { service, meter, chatbotAIService } = setup();
        meter.check.mockResolvedValue({
            allowed: false,
            reason: 'QUOTA_EXHAUSTED',
        });
        const blockedRes = {
            write: jest.fn(),
            end: jest.fn(),
            setHeader: jest.fn(),
        } as any;

        await service.handleTurn(blockedRes, turn);

        expect(chatbotAIService.streamChat).not.toHaveBeenCalled();
        const written = blockedRes.write.mock.calls
            .map((c: any[]) => c[0])
            .join('');
        expect(written).toContain('Sorry, I cannot answer right now.');
        expect(written).toContain('[DONE]');
        expect(blockedRes.end).toHaveBeenCalled();
    });

    // Agents made in the builder have no fallback line; the visitor still
    // gets a reply, in the chatbot's language, and it is kept in the inbox.
    it('streams a default reply in the chatbot language when no fallback is set', async () => {
        const { service, meter, messageRepository } = setup();
        meter.check.mockResolvedValue({ allowed: false });
        const blockedRes = {
            write: jest.fn(),
            end: jest.fn(),
            setHeader: jest.fn(),
        } as any;
        const builderTurn = {
            ...turn,
            account: {
                ...account,
                chatbot: {
                    ...account.chatbot,
                    fallbackMessage: undefined,
                    primaryLanguage: 'vi',
                },
            },
        };

        await service.handleTurn(blockedRes, builderTurn);

        const written = blockedRes.write.mock.calls
            .map((c: any[]) => c[0])
            .join('');
        expect(written).toContain('Xin lỗi');
        expect(messageRepository.insertPendingOutbound).toHaveBeenCalledWith(
            'conv-1',
            expect.any(String),
            expect.objectContaining({
                text: expect.stringContaining('Xin lỗi'),
            })
        );
    });

    // Public build: no meter is wired, so the turn reaches apps/ai as usual.
    it('generates the reply when no meter is wired', async () => {
        const { unmetered, chatbotAIService, messageRepository } = setup();

        await unmetered.handleTurn(res, turn);

        expect(chatbotAIService.streamChat).toHaveBeenCalled();
        expect(messageRepository.insertPendingOutbound).toHaveBeenCalledWith(
            'conv-1',
            expect.any(String),
            expect.objectContaining({ text: 'the bot reply' })
        );
    });

    // Describing images is an LLM call, so it must not run on a spent budget.
    it('builds no turn context when the budget is spent', async () => {
        const { service, meter, turnContext } = setup();
        meter.check.mockResolvedValue({ allowed: false });
        const build = jest.spyOn(turnContext, 'build');

        await service.handleTurn(
            { write: jest.fn(), end: jest.fn(), setHeader: jest.fn() } as any,
            turn
        );

        expect(build).not.toHaveBeenCalled();
    });

    it('records the tokens spent describing images', async () => {
        const { service, meter, turnContext } = setup();
        const describeUsage = {
            inputTokens: 40,
            outputTokens: 8,
            totalTokens: 48,
        };
        jest.spyOn(turnContext, 'build').mockResolvedValue({
            history: [],
            usage: describeUsage,
            usageModel: 'google/gemini-2.5-flash',
        } as any);

        await service.handleTurn(res, turn);

        expect(meter.record).toHaveBeenCalledWith(
            expect.objectContaining({
                workspaceId: 'ws-1',
                source: 'WIDGET',
                usage: describeUsage,
                model: 'google/gemini-2.5-flash',
            })
        );
    });

    it('still answers when recording the describe usage fails', async () => {
        const { service, meter, turnContext, chatbotAIService } = setup();
        meter.record.mockRejectedValue(new Error('db down'));
        jest.spyOn(turnContext, 'build').mockResolvedValue({
            history: [],
            usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        } as any);

        await service.handleTurn(res, turn);

        expect(chatbotAIService.streamChat).toHaveBeenCalled();
    });

    it('still persists the visitor message when the budget is spent', async () => {
        const { service, meter, messageRepository } = setup();
        meter.check.mockResolvedValue({ allowed: false });

        await service.handleTurn(
            { write: jest.fn(), end: jest.fn(), setHeader: jest.fn() } as any,
            turn
        );

        expect(messageRepository.upsertByExternalId).toHaveBeenCalled();
    });

    describe('a visitor asking for a person (#233)', () => {
        const personTurn = { ...turn, text: 'Can I talk to a real person?' };
        const streamed = () =>
            res.write.mock.calls.map((c: any[]) => c[0]).join('');

        beforeEach(() => res.write.mockClear());

        it("hands off on the owner's own keyword without asking the AI", async () => {
            const {
                service,
                conversationService,
                chatbotAIService,
                conversation,
            } = setup({
                handoffMatch: { keyword: 'person', source: 'custom' },
            });

            await service.handleTurn(res, personTurn);

            expect(conversationService.triggerHandoff).toHaveBeenCalledWith(
                conversation,
                'ws-1',
                'keyword_trigger',
                undefined
            );
            expect(chatbotAIService.streamChat).not.toHaveBeenCalled();
        });

        it('saves and streams the handoff reply, so the visitor knows staff will answer', async () => {
            const { service, messageRepository } = setup({
                handoffMatch: { keyword: 'person', source: 'custom' },
            });

            await service.handleTurn(res, personTurn);

            const reply =
                "I've passed your message to our staff. They will reply as soon as they can.";
            expect(
                messageRepository.insertPendingOutbound
            ).toHaveBeenCalledWith(
                'conv-1',
                expect.any(String),
                expect.objectContaining({
                    authorType: ENUM_MESSAGE_AUTHOR.BOT,
                    text: reply,
                })
            );
            expect(streamed()).toContain(JSON.stringify(reply).slice(1, -1));
        });

        it('hands off on a default keyword once the intent check says they want a person', async () => {
            const {
                service,
                conversationService,
                chatbotAIService,
                handoffIntent,
            } = setup({
                handoffMatch: { keyword: 'real person', source: 'default' },
                wantsPerson: true,
            });

            await service.handleTurn(res, personTurn);

            expect(handoffIntent.wantsPerson).toHaveBeenCalledWith(
                'Can I talk to a real person?',
                'real person'
            );
            expect(conversationService.triggerHandoff).toHaveBeenCalled();
            expect(chatbotAIService.streamChat).not.toHaveBeenCalled();
        });

        it('lets the agent answer when a default keyword is part of an ordinary question', async () => {
            const { service, conversationService, chatbotAIService } = setup({
                handoffMatch: { keyword: 'support', source: 'default' },
                wantsPerson: false,
            });

            await service.handleTurn(res, {
                ...turn,
                text: 'do you support COD?',
            });

            expect(conversationService.triggerHandoff).not.toHaveBeenCalled();
            expect(chatbotAIService.streamChat).toHaveBeenCalled();
        });
    });
});

describe('WidgetChatService attachments', () => {
    it('stores staged uploads on the visitor message', async () => {
        const { service, messageMedia, messageRepository } = setup();
        const attachments = [
            { key: 'widget-media/acc-1/abc/a.jpg', name: 'a.jpg' },
        ];

        await service.handleTurn(res, { ...turn, text: '', attachments });

        expect(messageMedia.adopt).toHaveBeenCalledWith(
            'widget-media/acc-1/abc',
            'conv-1',
            attachments
        );
        expect(messageRepository.upsertByExternalId).toHaveBeenCalledWith(
            'conv-1',
            'wm-1',
            expect.objectContaining({
                text: '',
                attachments: [
                    {
                        type: 'image',
                        key: 'conversations/conv-1/a.jpg',
                        name: 'a.jpg',
                    },
                ],
            })
        );
    });

    it('copies nothing for a text message', async () => {
        const { service, messageMedia } = setup();
        await service.handleTurn(res, turn);
        expect(messageMedia.adopt).not.toHaveBeenCalled();
    });

    it('refuses a message with no text and no attachments', async () => {
        const { service, messageRepository } = setup();
        await expect(
            service.handleTurn(res, { ...turn, text: '  ' })
        ).rejects.toThrow();
        expect(messageRepository.upsertByExternalId).not.toHaveBeenCalled();
    });

    it('sends the agent the photo notes, not just the typed text', async () => {
        const { service, turnContext, chatbotAIService } = setup();
        jest.spyOn(turnContext, 'build').mockResolvedValue({
            history: [],
            message: '[Image description: a red shirt]',
        } as any);
        const attachments = [{ key: 'widget-media/acc-1/abc/a.jpg' }];

        await service.handleTurn(res, { ...turn, text: '', attachments });

        const [params] = chatbotAIService.streamChat.mock.calls[0] as any;
        expect(params.message).toBe('[Image description: a red shirt]');
    });

    it('copies nothing again when the same message is sent twice', async () => {
        const { service, messageMedia } = setup({
            messageRepository: {
                findOne: jest.fn(async () => ({ id: 'msg-in' })),
            },
        });
        const attachments = [{ key: 'widget-media/acc-1/abc/a.jpg' }];

        await service.handleTurn(res, { ...turn, attachments });

        expect(messageMedia.adopt).not.toHaveBeenCalled();
    });

    it('refuses a photo-only message whose photos could not be copied', async () => {
        const { service, messageMedia, messageRepository } = setup();
        messageMedia.adopt.mockResolvedValueOnce([]);

        await expect(
            service.handleTurn(res, {
                ...turn,
                text: '',
                attachments: [{ key: 'widget-media/acc-1/abc/gone.jpg' }],
            })
        ).rejects.toThrow();
        expect(messageRepository.upsertByExternalId).not.toHaveBeenCalled();
    });

    describe('marketing opt-out', () => {
        it('records the message and confirms "dừng" instead of an agent reply', async () => {
            const {
                service,
                customerMarketing,
                chatbotAIService,
                messageRepository,
            } = setup({ optedOut: true });

            await service.handleTurn(res, { ...turn, text: 'dừng' });

            expect(customerMarketing.recordInbound).toHaveBeenCalledWith({
                customerId: 'cust-1',
                workspaceId: 'ws-1',
                text: 'dừng',
                conversationId: 'conv-1',
                messageId: 'msg-in',
            });
            expect(chatbotAIService.streamChat).not.toHaveBeenCalled();
            expect(customerMarketing.stopReplyText).toHaveBeenCalledWith(
                'ws-1',
                expect.anything()
            );
            expect(
                messageRepository.insertPendingOutbound
            ).toHaveBeenCalledWith(
                'conv-1',
                expect.any(String),
                expect.objectContaining({
                    authorType: ENUM_MESSAGE_AUTHOR.BOT,
                    text: expect.stringContaining('dừng gửi tin ưu đãi'),
                })
            );
        });

        it('stays quiet on "dừng" when the shop turned the confirmation off', async () => {
            const {
                service,
                customerMarketing,
                chatbotAIService,
                messageRepository,
            } = setup({ optedOut: true });
            customerMarketing.stopReplyText.mockResolvedValueOnce(null);

            await service.handleTurn(res, { ...turn, text: 'dừng' });

            expect(chatbotAIService.streamChat).not.toHaveBeenCalled();
            expect(
                messageRepository.insertPendingOutbound
            ).not.toHaveBeenCalled();
        });

        it('logs the tracked link the visitor arrived through, then answers', async () => {
            const { service, attribution, chatbotAIService } = setup();

            await service.handleTurn(res, {
                ...turn,
                referral: { code: 'trang-khuyen-mai', source: 'link' },
            });

            expect(attribution.recordArrival).toHaveBeenCalledWith({
                customerId: 'cust-1',
                workspaceId: 'ws-1',
                code: 'trang-khuyen-mai',
                conversationId: 'conv-1',
                messageId: 'msg-in',
            });
            expect(chatbotAIService.streamChat).toHaveBeenCalled();
        });

        it('answers when logging the source fails', async () => {
            const { service, attribution, chatbotAIService } = setup();
            attribution.recordArrival.mockRejectedValueOnce(
                new Error('db down')
            );

            await service.handleTurn(res, {
                ...turn,
                referral: { code: 'trang-khuyen-mai', source: 'link' },
            });

            expect(chatbotAIService.streamChat).toHaveBeenCalled();
        });

        it('still answers when recording fails', async () => {
            const { service, customerMarketing, chatbotAIService } = setup();
            customerMarketing.recordInbound.mockRejectedValueOnce(
                new Error('db down')
            );

            await service.handleTurn(res, turn);

            expect(chatbotAIService.streamChat).toHaveBeenCalled();
        });
    });
});
