import { ReplyGenerationService } from '@app/modules/platform/services/reply-generation.service';

// On prod, 1 in 4 replies that told the customer "I've passed this to staff"
// had no handover behind them. Once a reply is sent, apps/ai checks its claims
// against the turn's tool results and this service makes them true or honest.
describe('ReplyGenerationService promise check', () => {
    const usage = { inputTokens: 300, outputTokens: 20, totalTokens: 320 };

    function setup(
        options: {
            verdict?: object | Error;
            sent?: boolean;
            toolNotes?: string[];
            current?: boolean[];
            botEnabledAfter?: boolean;
            fallbackMessage?: string;
            attachments?: object[];
            guardrailBlocked?: boolean;
            guardrailEscalateOnBlock?: boolean;
            handoffFails?: boolean;
        } = {}
    ) {
        const verdict = options.verdict ?? {
            unbackedStaff: false,
            unbackedAction: false,
            correction: '',
        };
        const checkPromises =
            verdict instanceof Error
                ? jest.fn().mockRejectedValue(verdict)
                : jest.fn().mockResolvedValue({
                      ...verdict,
                      usage,
                      model: 'checker',
                  });
        const sent = options.sent ?? true;
        const isCurrent = jest.fn();
        for (const c of options.current ?? [true])
            isCurrent.mockResolvedValueOnce(c);
        isCurrent.mockResolvedValue((options.current ?? [true]).at(-1));
        const conversation = { id: 'c', botEnabled: true, account: 'acc-1' };
        const conversations = {
            findOneById: jest
                .fn()
                .mockResolvedValueOnce(conversation)
                .mockResolvedValue({
                    ...conversation,
                    botEnabled: options.botEnabledAfter ?? true,
                }),
            resetFallbackCount: jest.fn(),
            recordFallback: jest
                .fn()
                .mockResolvedValue({ triggered: false, conversation }),
            recordActivities: jest.fn().mockResolvedValue(undefined),
            triggerHandoff: options.handoffFails
                ? jest.fn().mockRejectedValue(new Error('gone'))
                : jest.fn().mockResolvedValue(undefined),
        };
        const sendMessage = jest.fn().mockResolvedValue({ externalId: 'ext' });
        const messageRepository = {
            findLatestInbound: jest.fn().mockResolvedValue({ id: 'm-1' }),
            insertPendingOutbound: jest.fn().mockResolvedValue({ id: 'r-1' }),
            markOutboundSent: jest.fn().mockResolvedValue(undefined),
            markOutboundFailed: jest.fn().mockResolvedValue(undefined),
            setToolNotes: jest.fn().mockResolvedValue(undefined),
        };
        const meter = {
            check: jest.fn().mockResolvedValue({ allowed: true }),
            record: jest.fn().mockResolvedValue(undefined),
        };
        const svc = new ReplyGenerationService(
            {
                findOne: jest.fn().mockResolvedValue({
                    id: 'acc-1',
                    type: 'FACEBOOK_PAGE',
                    chatbot: {
                        id: 'bot-1',
                        workspace: { id: 'ws-1' },
                        primaryLanguage: 'vi',
                        modelTextName: 'main-model',
                        fallbackMessage: options.fallbackMessage,
                        guardrailEscalateOnBlock:
                            options.guardrailEscalateOnBlock ?? false,
                    },
                }),
            } as any,
            {
                streamChat: jest.fn().mockResolvedValue({}),
                checkPromises,
            } as any,
            messageRepository as any,
            {
                get: () => ({
                    capabilities: {
                        reply: { audience: 'private', maxChars: 2000 },
                    },
                    startTyping: jest.fn(),
                    sendMessage,
                }),
            } as any,
            { current: jest.fn().mockResolvedValue(1), isCurrent } as any,
            {
                deliver: jest.fn().mockImplementation(async p => {
                    if (sent) {
                        await p.onSegmentPersist('Dạ em đã chuyển nhân viên');
                        await p.onSegmentPersist(
                            'phụ trách liên hệ anh ạ',
                            options.attachments
                        );
                    }
                    return {
                        anySent: sent,
                        superseded: false,
                        guardrailBlocked: options.guardrailBlocked ?? false,
                        guardrailReason: options.guardrailBlocked
                            ? 'unsafe'
                            : '',
                        generationFailed: false,
                        activities: [],
                        toolNotes: options.toolNotes ?? [],
                    };
                }),
            } as any,
            { get: jest.fn(() => conversations) } as any,
            { em: { fork: () => ({}) } } as any,
            { build: jest.fn().mockResolvedValue([]) } as any,
            {
                build: jest
                    .fn()
                    .mockResolvedValue({ history: [], message: 'x' }),
            } as any,
            meter as any
        );
        const run = () =>
            svc.run({
                conversationId: 'c',
                senderId: 's',
                customerId: 'cu',
                contactPointId: 'cp',
                texts: ['Đoàn 20 khách,', 'giảm 50% nhé'],
            });
        return { run, checkPromises, conversations, sendMessage, meter };
    }

    it('checks the sent reply against the turn’s tool results', async () => {
        const { run, checkPromises } = setup({
            toolNotes: ['schedule_followup {} -> {"followupId":"f-1"}'],
        });

        await run();

        expect(checkPromises).toHaveBeenCalledWith({
            chatbot_id: 'bot-1',
            customer_message: 'Đoàn 20 khách,\ngiảm 50% nhé',
            reply: 'Dạ em đã chuyển nhân viên\nphụ trách liên hệ anh ạ',
            tool_results: ['schedule_followup {} -> {"followupId":"f-1"}'],
        });
    });

    it('hands the chat over when the reply promised staff with no handover', async () => {
        const { run, conversations, sendMessage } = setup({
            verdict: {
                unbackedStaff: true,
                unbackedAction: false,
                correction: '',
            },
        });

        await expect(run()).resolves.toEqual({ status: 'delivered' });

        expect(conversations.triggerHandoff).toHaveBeenCalledWith(
            expect.objectContaining({ id: 'c' }),
            'ws-1',
            'promised_staff',
            'vi'
        );
        // The customer was already told; no second message.
        expect(sendMessage).not.toHaveBeenCalled();
    });

    it('sends the honest correction for any other unbacked claim', async () => {
        const correction =
            'Dạ bàn chưa được giữ ạ, anh cho em xin số điện thoại nhé.';
        const { run, conversations, sendMessage } = setup({
            verdict: { unbackedStaff: false, unbackedAction: true, correction },
        });

        await run();

        expect(sendMessage).toHaveBeenCalledWith(
            expect.anything(),
            's',
            expect.objectContaining({ fallbackText: correction })
        );
        expect(conversations.triggerHandoff).not.toHaveBeenCalled();
    });

    it('leaves the correction to the next turn when a newer message waits, but still hands over', async () => {
        const { run, conversations, sendMessage } = setup({
            verdict: {
                unbackedStaff: true,
                unbackedAction: true,
                correction: 'Dạ chưa giữ bàn ạ.',
            },
            current: [false],
        });

        await run();

        expect(sendMessage).not.toHaveBeenCalled();
        expect(conversations.triggerHandoff).toHaveBeenCalled();
    });

    it('skips the check when the chat was handed over during the turn', async () => {
        const { run, checkPromises } = setup({ botEnabledAfter: false });

        await run();

        expect(checkPromises).not.toHaveBeenCalled();
    });

    it('bills the check at the checker model', async () => {
        const { run, meter } = setup();

        await run();

        expect(meter.record).toHaveBeenCalledWith(
            expect.objectContaining({ usage, model: 'checker' })
        );
    });

    it('still delivers when the check fails', async () => {
        const { run, conversations } = setup({ verdict: new Error('down') });

        await expect(run()).resolves.toEqual({ status: 'delivered' });
        expect(conversations.triggerHandoff).not.toHaveBeenCalled();
    });

    // The owner's line often says staff will check; then staff must see it.
    it('checks the fallback line too', async () => {
        const { run, checkPromises, conversations } = setup({
            sent: false,
            fallbackMessage: 'Dạ em xin phép kiểm tra lại với nhân viên ạ',
            verdict: {
                unbackedStaff: true,
                unbackedAction: false,
                correction: '',
            },
        });

        await run();

        expect(checkPromises).toHaveBeenCalledWith(
            expect.objectContaining({
                reply: 'Dạ em xin phép kiểm tra lại với nhân viên ạ',
                tool_results: [],
            })
        );
        expect(conversations.triggerHandoff).toHaveBeenCalledWith(
            expect.anything(),
            'ws-1',
            'promised_staff',
            'vi'
        );
    });

    // A sent photo is not in the tool notes (send_image is not remembered),
    // so the check is told about it, or it would call the photo unsent.
    it('tells the check about photos and files that went out with the reply', async () => {
        const { run, checkPromises } = setup({
            attachments: [{ type: 'image', url: 'https://x/a.jpg' }],
        });

        await run();

        expect(checkPromises.mock.calls[0][0].tool_results).toEqual([
            'send_media -> 1 photo or file delivered with this reply',
        ]);
    });

    it('never fails a delivered turn when acting on the check fails', async () => {
        const { run } = setup({
            verdict: {
                unbackedStaff: true,
                unbackedAction: false,
                correction: '',
            },
            handoffFails: true,
        });

        await expect(run()).resolves.toEqual({ status: 'delivered' });
    });

    // With no escalation on a block, the owner's line may promise staff.
    it('checks the fallback line sent on a guardrail block', async () => {
        const { run, checkPromises, conversations } = setup({
            sent: false,
            guardrailBlocked: true,
            fallbackMessage: 'Dạ em xin phép kiểm tra lại với nhân viên ạ',
            verdict: {
                unbackedStaff: true,
                unbackedAction: false,
                correction: '',
            },
        });

        await run();

        expect(checkPromises).toHaveBeenCalledWith(
            expect.objectContaining({
                reply: 'Dạ em xin phép kiểm tra lại với nhân viên ạ',
            })
        );
        expect(conversations.triggerHandoff).toHaveBeenCalledTimes(1);
    });

    it('skips the check when the guardrail block already escalated', async () => {
        const { run, checkPromises } = setup({
            sent: false,
            guardrailBlocked: true,
            guardrailEscalateOnBlock: true,
            fallbackMessage: 'Dạ em xin phép kiểm tra lại với nhân viên ạ',
        });

        await run();

        expect(checkPromises).not.toHaveBeenCalled();
    });
});
