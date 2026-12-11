import * as Sentry from '@sentry/nestjs';
import { ReplyGenerationService } from '../../../src/modules/platform/services/reply-generation.service';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }));

describe('ReplyGenerationService.run', () => {
    it('no-ops when texts is empty', async () => {
        const svc = new ReplyGenerationService(
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any
        );
        await expect(
            svc.run({
                conversationId: 'c',
                senderId: 's',
                customerId: 'cu',
                contactPointId: 'cp',
                texts: [],
            })
        ).resolves.toEqual({ status: 'skipped', reason: 'no_texts' });
    });

    it('captures the current lease epoch before streaming', async () => {
        const lease = {
            current: jest.fn().mockResolvedValue(5),
            isCurrent: jest.fn().mockResolvedValue(true),
        };
        const conversationService = {
            findOneById: jest.fn().mockResolvedValue(null),
        };
        const moduleRef = { get: jest.fn(() => conversationService) };
        const svc = new ReplyGenerationService(
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            lease as any,
            {} as any,
            moduleRef as any,
            { em: { fork: () => ({}) } } as any,
            {} as any,
            {} as any,
            {} as any
        );
        const outcome = await svc.run({
            conversationId: 'c',
            senderId: 's',
            customerId: 'cu',
            contactPointId: 'cp',
            texts: ['hi'],
        });
        expect(lease.current).toHaveBeenCalledWith('c');
        expect(outcome).toEqual({
            status: 'skipped',
            reason: 'no_conversation',
        });
    });

    /** A service whose Turn context is `context`; apps/ai's stream fails. */
    function serviceWith(
        context: object,
        meter?: object,
        options: {
            capabilities?: object;
            typingIndicator?: boolean;
            primaryLanguage?: string;
            current?: boolean;
            repliesPaused?: boolean;
        } = {}
    ) {
        const streamChat = jest.fn().mockRejectedValue(new Error('stop'));
        const sendMessage = jest
            .fn()
            .mockResolvedValue({ externalId: 'ext-1' });
        const messageRepository = {
            findLatestInbound: jest.fn().mockResolvedValue({ id: 'm-1' }),
            insertPendingOutbound: jest.fn().mockResolvedValue(undefined),
            markOutboundSent: jest.fn().mockResolvedValue(undefined),
            markOutboundFailed: jest.fn().mockResolvedValue(undefined),
        };
        const turnContext = { build: jest.fn().mockResolvedValue(context) };
        const svc = new ReplyGenerationService(
            {
                findOne: jest.fn().mockResolvedValue({
                    id: 'acc-1',
                    type: 'TELEGRAM_BOT',
                    repliesPaused: options.repliesPaused ?? false,
                    chatbot: {
                        id: 'bot-1',
                        workspace: { id: 'ws-1' },
                        typingIndicator: options.typingIndicator,
                        primaryLanguage: options.primaryLanguage,
                    },
                }),
            } as any,
            { streamChat } as any,
            messageRepository as any,
            {
                get: () => ({
                    capabilities: {
                        reply: { audience: 'private', maxChars: 2000 },
                        ...(options.capabilities ?? { typing: true }),
                    },
                    startTyping: jest.fn().mockResolvedValue(undefined),
                    sendMessage,
                }),
            } as any,
            {
                current: jest.fn().mockResolvedValue(1),
                isCurrent: jest.fn().mockResolvedValue(options.current ?? true),
            } as any,
            {} as any,
            {
                get: jest.fn(() => ({
                    findOneById: jest.fn().mockResolvedValue({
                        botEnabled: true,
                        account: 'acc-1',
                    }),
                })),
            } as any,
            { em: { fork: () => ({}) } } as any,
            { build: jest.fn().mockResolvedValue([]) } as any,
            turnContext as any,
            meter as any
        );
        const run = (messageIds?: string[]) =>
            svc.run({
                conversationId: 'c',
                senderId: 's',
                customerId: 'cu',
                contactPointId: 'cp',
                texts: ['giá bao nhiêu?'],
                messageIds,
            });
        return { run, streamChat, turnContext, sendMessage };
    }

    // The toggle can flip while a burst waits in the debounce.
    it('skips the turn when replies are paused on the channel', async () => {
        const { run, streamChat } = serviceWith(
            { history: [], message: 'x' },
            undefined,
            { repliesPaused: true }
        );

        await expect(run()).resolves.toEqual({
            status: 'skipped',
            reason: 'replies_paused',
        });
        expect(streamChat).not.toHaveBeenCalled();
    });

    // The edge logs a non-2xx /poc/reply; a swallowed stream error used to
    // look like success, so the silent bot left no trace anywhere.
    it('reports a failed stream as failed, not as done', async () => {
        const { run } = serviceWith({ history: [], message: 'x' });

        await expect(run()).resolves.toEqual({
            status: 'failed',
            reason: 'stream_failed',
        });
    });

    // #87: the conversation id joins this Sentry event to apps/ai's logs.
    it('tags a failed stream in Sentry with the conversation id', async () => {
        const { run } = serviceWith({ history: [], message: 'x' });

        await run();

        expect(Sentry.captureException).toHaveBeenCalledWith(
            expect.any(Error),
            {
                tags: expect.objectContaining({
                    reply_failure: 'ai_stream',
                    conversation_id: 'c',
                }),
            }
        );
    });

    // Agents made in the builder have no fallback line: out of tokens, the
    // customer still gets a reply, in the chatbot's language.
    it('sends the default reply in the chatbot language when the budget is spent and no fallback is set', async () => {
        const meter = {
            check: jest
                .fn()
                .mockResolvedValue({ allowed: false, reason: 'quota' }),
            record: jest.fn(),
        };
        const { run, streamChat, sendMessage } = serviceWith(
            { history: [], message: 'x' },
            meter,
            { primaryLanguage: 'vi' }
        );

        await expect(run()).resolves.toEqual({ status: 'delivered' });
        expect(streamChat).not.toHaveBeenCalled();
        expect(sendMessage).toHaveBeenCalledWith(
            expect.anything(),
            's',
            expect.objectContaining({
                fallbackText: expect.stringContaining('Xin lỗi'),
            })
        );
    });

    // The newer message's own turn is blocked too and says the same line.
    it('sends the budget line once when a newer message is waiting', async () => {
        const meter = {
            check: jest
                .fn()
                .mockResolvedValue({ allowed: false, reason: 'quota' }),
            record: jest.fn(),
        };
        const { run, sendMessage } = serviceWith(
            { history: [], message: 'x' },
            meter,
            { current: false }
        );

        await expect(run()).resolves.toEqual({
            status: 'skipped',
            reason: 'superseded',
        });
        expect(sendMessage).not.toHaveBeenCalled();
    });

    // Telegram drops a chat action after 5s; the 9s default left the
    // customer without a typing indicator for long stretches (#181).
    it("re-sends the typing indicator at the adapter's own interval", async () => {
        const setIntervalSpy = jest.spyOn(global, 'setInterval');
        const { run } = serviceWith({ history: [], message: 'x' }, undefined, {
            capabilities: { typing: true, typingRefreshMs: 4000 },
            typingIndicator: true,
        });

        await run();

        expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 4000);
        setIntervalSpy.mockRestore();
    });

    it('never re-sends typing faster than once a second', async () => {
        const setIntervalSpy = jest.spyOn(global, 'setInterval');
        const { run } = serviceWith({ history: [], message: 'x' }, undefined, {
            capabilities: { typing: true, typingRefreshMs: 0 },
            typingIndicator: true,
        });

        await run();

        expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 1000);
        setIntervalSpy.mockRestore();
    });

    it('falls back to the default typing interval', async () => {
        const setIntervalSpy = jest.spyOn(global, 'setInterval');
        const { run } = serviceWith({ history: [], message: 'x' }, undefined, {
            typingIndicator: true,
        });

        await run();

        expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 9000);
        setIntervalSpy.mockRestore();
    });

    // #250: describing the burst's images is a model call too. A blocked
    // turn must not run it and leave its tokens unrecorded.
    it('describes no images when the budget blocks the turn', async () => {
        const meter = {
            check: jest
                .fn()
                .mockResolvedValue({ allowed: false, reason: 'quota' }),
            record: jest.fn(),
        };
        const { run, turnContext } = serviceWith(
            { history: [], message: 'x' },
            meter
        );

        await run();

        expect(turnContext.build).not.toHaveBeenCalled();
        expect(meter.record).not.toHaveBeenCalled();
    });

    // Burst and history rules are TurnContextService's (its own spec); here
    // only that the Turn sends apps/ai what the context built.
    it('sends apps/ai the Turn context for the burst', async () => {
        const context = {
            history: [{ role: 'user', content: 'earlier' }],
            message: 'giá bao nhiêu?\n[Image description: A shirt]',
        };
        const { run, streamChat, turnContext } = serviceWith(context);

        await run();

        expect(turnContext.build).toHaveBeenCalledWith(
            'c',
            { texts: ['giá bao nhiêu?'], messageIds: undefined },
            'bot-1'
        );
        expect(streamChat.mock.calls[0][0]).toEqual(
            expect.objectContaining(context)
        );
    });

    // Messages saved after the burst's last one can join the running turn.
    it("asks apps/ai to steer in the customer's messages after the burst", async () => {
        const { run, streamChat } = serviceWith({ history: [], message: 'x' });

        await run(['m-1', 'm-2']);

        expect(streamChat.mock.calls[0][0]).toEqual(
            expect.objectContaining({ steer_after_message_id: 'm-2' })
        );
    });

    // The model is told where its reply goes out, so it writes to fit.
    it("tells apps/ai the channel's reply shape", async () => {
        const { run, streamChat } = serviceWith(
            { history: [], message: 'x' },
            undefined,
            {
                capabilities: {
                    reply: {
                        audience: 'public',
                        maxChars: 500,
                        chainedParts: 3,
                    },
                },
            }
        );

        await run();

        expect(streamChat.mock.calls[0][0].channel).toEqual({
            name: 'telegram',
            audience: 'public',
            max_chars: 500,
            max_parts: 3,
        });
    });

    // The vision tokens were spent describing the burst, whatever happens
    // to the reply after.
    it('bills describing the images even when the reply fails', async () => {
        const usage = { inputTokens: 900, outputTokens: 60, totalTokens: 960 };
        const meter = {
            check: jest.fn().mockResolvedValue({ allowed: true }),
            record: jest.fn().mockResolvedValue(undefined),
        };
        const { run } = serviceWith(
            {
                history: [],
                message: 'x',
                usage,
                usageModel: 'google/gemini-2.5-flash',
            },
            meter
        );

        await run();

        // Priced at the vision model, apart from the reply's own tokens.
        expect(meter.record).toHaveBeenCalledWith(
            expect.objectContaining({
                usage,
                model: 'google/gemini-2.5-flash',
            })
        );
    });
    // #286: the operator view shows what the agent did for a channel reply.
    describe('agent activity', () => {
        const activities = [
            { kind: 'SKILL', label: 'refunds', at: new Date() },
        ];

        function deliveringService(
            anySent: boolean,
            endedWithoutReply = false,
            delivered: object[] = activities,
            steeredMessageIds: string[] = [],
            current: boolean | boolean[] = true,
            guardrailBlocked = false,
            sendFailed = false
        ) {
            const isCurrent = jest.fn();
            for (const c of [current].flat())
                isCurrent.mockResolvedValueOnce(c);
            isCurrent.mockResolvedValue([current].flat().at(-1));
            const result = {
                anySent,
                superseded: false,
                guardrailBlocked,
                guardrailReason: guardrailBlocked ? 'unsafe' : '',
                generationFailed: false,
                activities: delivered,
                toolNotes: [],
                endedWithoutReply,
                steeredMessageIds,
            };
            const conversations = {
                findOneById: jest.fn().mockResolvedValue({
                    botEnabled: true,
                    account: 'acc-1',
                }),
                resetFallbackCount: jest.fn(),
                recordFallback: jest.fn().mockResolvedValue({
                    triggered: false,
                }),
                recordActivities: jest.fn().mockResolvedValue(undefined),
                triggerHandoff: jest.fn().mockResolvedValue(undefined),
            };
            const svc = new ReplyGenerationService(
                {
                    findOne: jest.fn().mockResolvedValue({
                        id: 'acc-1',
                        type: 'FACEBOOK_PAGE',
                        chatbot: {
                            id: 'bot-1',
                            workspace: { id: 'ws-1' },
                            ...(guardrailBlocked && {
                                fallbackMessage: 'FB',
                                guardrailEscalateOnBlock: true,
                            }),
                        },
                    }),
                } as any,
                { streamChat: jest.fn().mockResolvedValue({}) } as any,
                {
                    findLatestInbound: jest
                        .fn()
                        .mockResolvedValue({ id: 'm-1' }),
                    markOutboundFailed: jest.fn().mockResolvedValue(undefined),
                } as any,
                {
                    get: () => ({
                        capabilities: {
                            reply: { audience: 'private', maxChars: 2000 },
                        },
                        startTyping: jest.fn(),
                    }),
                } as any,
                {
                    current: jest.fn().mockResolvedValue(1),
                    isCurrent,
                } as any,
                {
                    deliver: jest.fn().mockImplementation(async p => {
                        if (sendFailed)
                            await p.onFailed('n-1', new Error('refused'));
                        return result;
                    }),
                } as any,
                { get: jest.fn(() => conversations) } as any,
                { em: { fork: () => ({}) } } as any,
                { build: jest.fn().mockResolvedValue([]) } as any,
                {
                    build: jest
                        .fn()
                        .mockResolvedValue({ history: [], message: 'x' }),
                } as any
            );
            const run = () =>
                svc.run({
                    conversationId: 'c',
                    senderId: 's',
                    customerId: 'cu',
                    contactPointId: 'cp',
                    texts: ['hoàn tiền?'],
                });
            return { run, conversations };
        }

        it('records what the agent did once the reply reached the customer', async () => {
            const { run, conversations } = deliveringService(true);

            await run();

            expect(conversations.recordActivities).toHaveBeenCalledWith(
                'c',
                activities
            );
        });

        it('records only the silence for a turn the agent ended without a reply', async () => {
            const noReply = {
                kind: 'NO_REPLY',
                label: 'customer said ok',
                at: new Date(),
            };
            const { run, conversations } = deliveringService(false, true, [
                ...activities,
                noReply,
            ]);

            await run();

            // Its other steps would splice under the next, unrelated reply.
            expect(conversations.recordActivities).toHaveBeenCalledWith('c', [
                noReply,
            ]);
        });

        it('sends no fallback when the agent chose to end without a reply', async () => {
            const { run, conversations } = deliveringService(false, true);

            await expect(run()).resolves.toEqual({
                status: 'skipped',
                reason: 'ended_without_reply',
            });
            expect(conversations.recordFallback).not.toHaveBeenCalled();
        });

        // The edge drops these from its pending burst, so no follow-up turn
        // answers them a second time.
        it('reports the messages the agent steered into the turn', async () => {
            const { run } = deliveringService(true, false, activities, ['m-9']);

            await expect(run()).resolves.toEqual({
                status: 'delivered',
                steeredMessageIds: ['m-9'],
            });
        });

        it('leaves steered messages to the follow-up when nothing was sent', async () => {
            const { run } = deliveringService(false, false, activities, [
                'm-9',
            ]);

            const outcome = await run();

            expect(outcome).not.toHaveProperty('steeredMessageIds');
        });

        // A tool ran, so the newer message could not supersede the turn; its
        // follow-up turn answers, with no fallback line before it.
        it('sends no fallback when a newer message waits for its own turn', async () => {
            const { run, conversations } = deliveringService(
                false,
                false,
                activities,
                [],
                false
            );

            await expect(run()).resolves.toEqual({
                status: 'skipped',
                reason: 'superseded',
            });
            expect(conversations.recordFallback).not.toHaveBeenCalled();
        });

        // The newer message lands while the fallback is being recorded, after
        // the first lease check: its follow-up turn still answers alone.
        it('sends no fallback when a newer message lands as the fallback is due', async () => {
            const { run, conversations } = deliveringService(
                false,
                false,
                activities,
                [],
                [true, false]
            );

            await expect(run()).resolves.toEqual({
                status: 'skipped',
                reason: 'superseded',
            });
            expect(conversations.recordFallback).toHaveBeenCalled();
        });

        // A tool ran before the guardrail blocked the reply, so the newer
        // message could not supersede the turn: its own turn answers alone.
        it('escalates but sends no guardrail fallback when a newer message waits for its own turn', async () => {
            const { run, conversations } = deliveringService(
                false,
                false,
                activities,
                [],
                false,
                true
            );

            await expect(run()).resolves.toEqual({
                status: 'skipped',
                reason: 'superseded',
            });
            // Escalation still happens; only the line is skipped.
            expect(conversations.triggerHandoff).toHaveBeenCalled();
        });

        // The reply was written but the channel refused it: the fallback
        // line would tell the customer the bot had no answer, and count
        // toward handing the chat to staff.
        it('sends no fallback when the written reply could not be delivered', async () => {
            const { run, conversations } = deliveringService(
                false,
                false,
                activities,
                [],
                true,
                false,
                true
            );

            await expect(run()).resolves.toEqual({
                status: 'failed',
                reason: 'send_failed',
            });
            expect(conversations.recordFallback).not.toHaveBeenCalled();
        });

        // A newer message's turn will answer: no reply-miss report.
        it('reports a refused reply as superseded when a newer message waits', async () => {
            const { run } = deliveringService(
                false,
                false,
                activities,
                [],
                false,
                false,
                true
            );

            await expect(run()).resolves.toEqual({
                status: 'skipped',
                reason: 'superseded',
            });
        });

        it('records nothing when no reply was sent', async () => {
            const { run, conversations } = deliveringService(false);

            await run();

            expect(conversations.recordActivities).not.toHaveBeenCalled();
        });
    });
});
