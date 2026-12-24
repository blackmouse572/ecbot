import { Test, TestingModule } from '@nestjs/testing';
import { ENUM_CONVERSATION_STATUS } from '../../../src/modules/conversation/enums/conversation.enum';
import { ConversationGetResponseDto } from '../../../src/modules/conversation/dtos/response/conversation.get.response.dto';
import { ConversationService } from '../../../src/modules/conversation/services/conversation.service';
import { ConversationMemoryService } from '../../../src/modules/platform/services/conversation-memory.service';
import { CustomerTagAssignmentService } from '../../../src/modules/customer/services/customer-tag-assignment.service';
import { HAND_BACK_PICKUP } from '../../../src/modules/conversation/interfaces/hand-back-pickup.interface';

describe('ConversationService', () => {
    let service: ConversationService;

    const mockConversationRepository = {
        findByChatbotAccountSender: jest.fn(),
        create: jest.fn(),
        findOneById: jest.fn(),
        findByWorkspace: jest.fn(),
        countByWorkspace: jest.fn(),
        updateEntity: jest.fn(),
        getTotal: jest.fn(),
        countWaitingByChannel: jest.fn(),
    };

    const mockWorkspaceMemberRepository = {
        findActiveByWorkspace: jest.fn(),
    };

    const mockNotificationService = {
        create: jest.fn(),
        createHandoff: jest.fn(),
        createTagNotice: jest.fn(),
    };

    const mockChatbotAIService = {
        deleteSession: jest.fn().mockResolvedValue(undefined),
    };

    const mockConversationReadRepository = {
        upsertRead: jest.fn().mockResolvedValue(undefined),
        getUnreadCounts: jest.fn().mockResolvedValue(new Map()),
        findByOperatorConversation: jest.fn().mockResolvedValue(null),
    };

    // #170: resolving a conversation schedules the tag classifier.
    const mockCustomerTagClassifierService = {
        scheduleOnResolved: jest.fn().mockResolvedValue(undefined),
        scheduleAfterMessage: jest.fn().mockResolvedValue(undefined),
    };

    const mockModuleRef = {
        get: jest.fn(),
    };

    const mockMessageRepository = {
        create: jest.fn().mockResolvedValue(undefined),
        findNewest: jest.fn().mockResolvedValue([]),
    };

    const mockActivityService = {
        createByBotWithWorkspace: jest.fn().mockResolvedValue(undefined),
    };

    // What the bot reads in its history once staff hand a conversation back.
    const handledNote = () =>
        expect.objectContaining({
            conversation: { id: 'conv-1' },
            direction: 'OUTBOUND',
            authorType: 'SYSTEM',
            text: expect.stringContaining('[Handled by staff]'),
        });

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ConversationService,
                {
                    provide: 'ConversationRepository',
                    useValue: mockConversationRepository,
                },
                {
                    provide: 'WorkspaceMemberRepository',
                    useValue: mockWorkspaceMemberRepository,
                },
                {
                    provide: 'NotificationService',
                    useValue: mockNotificationService,
                },
                {
                    provide: 'ChatbotAIService',
                    useValue: mockChatbotAIService,
                },
            ],
        })
            .overrideProvider(ConversationService)
            .useFactory({
                factory: () =>
                    new ConversationService(
                        mockConversationRepository as any,
                        mockWorkspaceMemberRepository as any,
                        mockNotificationService as any,
                        mockChatbotAIService as any,
                        mockConversationReadRepository as any,
                        mockCustomerTagClassifierService as any,
                        mockModuleRef as any,
                        mockMessageRepository as any,
                        mockActivityService as any
                    ),
            })
            .compile();

        service = module.get<ConversationService>(ConversationService);

        jest.clearAllMocks();
    });

    describe('findOrCreate', () => {
        it('should return existing conversation if found', async () => {
            const existingConversation = {
                id: 'conv-1',
                chatbot: 'chatbot-1',
                account: 'account-1',
                senderId: 'sender-1',
                status: ENUM_CONVERSATION_STATUS.OPEN,
                fallbackCount: 0,
            };

            mockConversationRepository.findByChatbotAccountSender.mockResolvedValue(
                existingConversation
            );

            const result = await service.findOrCreate({
                chatbotId: 'chatbot-1',
                accountId: 'account-1',
                senderId: 'sender-1',
            });

            expect(result).toEqual(existingConversation);
            expect(
                mockConversationRepository.findByChatbotAccountSender
            ).toHaveBeenCalledWith('chatbot-1', 'account-1', 'sender-1');
            expect(mockConversationRepository.create).not.toHaveBeenCalled();
        });

        it('should create a new conversation if not found', async () => {
            const newConversation = {
                id: 'conv-new',
                chatbot: 'chatbot-1',
                account: 'account-1',
                senderId: 'sender-1',
                status: ENUM_CONVERSATION_STATUS.OPEN,
                fallbackCount: 0,
            };

            mockConversationRepository.findByChatbotAccountSender.mockResolvedValue(
                null
            );
            mockConversationRepository.create.mockResolvedValue(
                newConversation
            );

            const result = await service.findOrCreate({
                chatbotId: 'chatbot-1',
                accountId: 'account-1',
                senderId: 'sender-1',
            });

            expect(result).toEqual(newConversation);
            expect(mockConversationRepository.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    senderId: 'sender-1',
                    status: ENUM_CONVERSATION_STATUS.OPEN,
                    fallbackCount: 0,
                })
            );
        });
    });

    describe('imported history dates the thread', () => {
        it('creates the conversation at the first imported message time', async () => {
            const at = new Date('2026-09-10T03:00:00Z');
            mockConversationRepository.findByChatbotAccountSender.mockResolvedValue(
                null
            );
            mockConversationRepository.create.mockResolvedValue({ id: 'c' });

            await service.findOrCreate({
                chatbotId: 'chatbot-1',
                accountId: 'account-1',
                senderId: 'sender-1',
                lastMessageAt: at,
            });

            expect(mockConversationRepository.create).toHaveBeenCalledWith(
                expect.objectContaining({ lastMessageAt: at })
            );
        });

        it('only moves the thread forward to an imported message time', async () => {
            const at = new Date('2026-09-10T03:00:00Z');
            mockConversationRepository.findByChatbotAccountSender.mockResolvedValue(
                { id: 'conv-1' }
            );

            await service.touchLastMessage(
                'chatbot-1',
                'account-1',
                'sender-1',
                at
            );

            expect(
                mockConversationRepository.updateEntity
            ).toHaveBeenCalledWith(
                {
                    id: 'conv-1',
                    $or: [
                        { lastMessageAt: null },
                        { lastMessageAt: { $lt: at } },
                    ],
                },
                { lastMessageAt: at }
            );
        });
    });

    describe('setTimezone', () => {
        it('writes the timezone, null included', async () => {
            mockConversationRepository.updateEntity.mockResolvedValue({
                id: 'conv-1',
            });

            await service.setTimezone('conv-1', 'America/New_York');
            await service.setTimezone('conv-1', null);

            expect(mockConversationRepository.updateEntity.mock.calls).toEqual([
                [{ id: 'conv-1' }, { timezone: 'America/New_York' }],
                [{ id: 'conv-1' }, { timezone: null }],
            ]);
        });
    });

    describe('conversation memory on hand-back', () => {
        const memory = { catchUp: jest.fn().mockResolvedValue(undefined) };

        beforeEach(() => {
            mockModuleRef.get.mockImplementation((token: unknown) =>
                token === ConversationMemoryService ? memory : undefined
            );
            mockConversationRepository.findOneById.mockResolvedValue({
                id: 'conv-1',
                botEnabled: false,
            });
            mockConversationRepository.updateEntity.mockResolvedValue({
                id: 'conv-1',
            });
        });

        afterEach(() => mockModuleRef.get.mockReset());

        // What staff said while the bot was off is summarized before the
        // bot's next reply, not left out of its view.
        it('queues the summary when staff switch the bot back on', async () => {
            await service.setBotEnabled('conv-1', true);
            expect(memory.catchUp).toHaveBeenCalledWith('conv-1');
        });

        it('queues the summary when staff resolve', async () => {
            await service.updateStatus(
                'conv-1',
                ENUM_CONVERSATION_STATUS.RESOLVED
            );
            expect(memory.catchUp).toHaveBeenCalledWith('conv-1');
        });

        it('still hands back when the summary cannot be queued', async () => {
            memory.catchUp.mockRejectedValueOnce(new Error('no queue'));
            await expect(
                service.setBotEnabled('conv-1', true)
            ).resolves.toBeDefined();
        });
    });

    describe('setBotEnabled', () => {
        it('should flip the bot off without raising an alarm (no handoffAt)', async () => {
            const conversation = { id: 'conv-1', botEnabled: true };

            mockConversationRepository.findOneById.mockResolvedValue(
                conversation
            );
            mockConversationRepository.updateEntity.mockResolvedValue({
                ...conversation,
                botEnabled: false,
            });

            await service.setBotEnabled('conv-1', false, 'Handling VIP myself');

            const [, patch] =
                mockConversationRepository.updateEntity.mock.calls[0];
            expect(patch.botEnabled).toBe(false);
            expect(patch.handoffReason).toBe('Handling VIP myself');
            expect(patch.handoffAt).toBeUndefined();
        });

        it('should clear handoff state when re-enabling the bot', async () => {
            const conversation = { id: 'conv-1', botEnabled: false };

            mockConversationRepository.findOneById.mockResolvedValue(
                conversation
            );
            mockConversationRepository.updateEntity.mockResolvedValue({
                ...conversation,
                botEnabled: true,
            });

            await service.setBotEnabled('conv-1', true);

            expect(
                mockConversationRepository.updateEntity
            ).toHaveBeenCalledWith(
                { id: 'conv-1' },
                expect.objectContaining({
                    botEnabled: true,
                    handoffAt: null,
                    handoffReason: null,
                    fallbackCount: 0,
                })
            );
        });

        // #140: an operator manually returning a handed-off conversation to the
        // bot is a handoff->bot resume point just like reopening a RESOLVED
        // conversation. Reseed-on-resume: wipe the AI checkpointer thread so the
        // next turn rebuilds full history (including OPERATOR messages sent
        // during handoff) from the DB.
        it('deletes the AI session when re-enabling the bot (handoff -> bot resume)', async () => {
            const conversation = { id: 'conv-1', botEnabled: false };

            mockConversationRepository.findOneById.mockResolvedValue(
                conversation
            );
            mockConversationRepository.updateEntity.mockResolvedValue({
                ...conversation,
                botEnabled: true,
            });

            await service.setBotEnabled('conv-1', true);
            await new Promise(resolve => setImmediate(resolve));

            expect(mockChatbotAIService.deleteSession).toHaveBeenCalledWith(
                'conv-1'
            );
        });

        it('leaves a handled note for the bot when staff switch it back on', async () => {
            const conversation = { id: 'conv-1', botEnabled: false };
            mockConversationRepository.findOneById.mockResolvedValue(
                conversation
            );
            // The ORM updates the loaded entity in place.
            mockConversationRepository.updateEntity.mockImplementation(
                async (_find, patch) => Object.assign(conversation, patch)
            );

            await service.setBotEnabled('conv-1', true);

            expect(mockMessageRepository.create).toHaveBeenCalledWith(
                handledNote()
            );
        });

        describe('customer messages staff left unanswered', () => {
            const processor = {
                pickUpUnanswered: jest.fn().mockResolvedValue(undefined),
            };
            const at = (iso: string) => new Date(iso);
            const history = [
                {
                    id: 'm-0',
                    direction: 'INBOUND',
                    authorType: 'CUSTOMER',
                    dateSent: at('2026-12-13T08:00:00Z'),
                },
                {
                    id: 'm-1',
                    direction: 'OUTBOUND',
                    authorType: 'BOT',
                    dateSent: at('2026-12-13T08:00:05Z'),
                },
                {
                    id: 'm-2',
                    direction: 'INBOUND',
                    authorType: 'CUSTOMER',
                    dateSent: at('2026-12-13T08:01:00Z'),
                },
                {
                    id: 'm-3',
                    direction: 'INBOUND',
                    authorType: 'CUSTOMER',
                    dateSent: at('2026-12-13T08:02:00Z'),
                },
            ];

            beforeEach(() => {
                const conversation = { id: 'conv-1', botEnabled: false };
                mockConversationRepository.findOneById.mockResolvedValue(
                    conversation
                );
                mockConversationRepository.updateEntity.mockImplementation(
                    async (_find, patch) => Object.assign(conversation, patch)
                );
                mockModuleRef.get.mockImplementation(token =>
                    token === HAND_BACK_PICKUP ? processor : undefined
                );
            });

            it('puts the note before them and has the bot answer them', async () => {
                mockMessageRepository.findNewest.mockResolvedValueOnce(history);

                await service.setBotEnabled('conv-1', true);

                // The note marks what staff handled: everything before the
                // messages nobody answered.
                expect(mockMessageRepository.create).toHaveBeenCalledWith(
                    expect.objectContaining({
                        authorType: 'SYSTEM',
                        dateSent: at('2026-12-13T08:00:59.999Z'),
                    })
                );
                expect(processor.pickUpUnanswered).toHaveBeenCalledWith(
                    'conv-1',
                    [history[2], history[3]]
                );
            });

            it('has nothing to answer when staff replied last', async () => {
                mockMessageRepository.findNewest.mockResolvedValueOnce([
                    ...history,
                    {
                        id: 'm-4',
                        direction: 'OUTBOUND',
                        authorType: 'OPERATOR',
                        dateSent: at('2026-12-13T08:03:00Z'),
                    },
                ]);

                await service.setBotEnabled('conv-1', true);

                expect(processor.pickUpUnanswered).not.toHaveBeenCalled();
                const [note] = mockMessageRepository.create.mock.calls[0];
                expect(note.dateSent.getTime()).toBeGreaterThan(
                    at('2026-12-13T08:03:00Z').getTime()
                );
            });

            it('answers nothing on resolve: staff closed the conversation', async () => {
                mockConversationRepository.findOneById.mockResolvedValue({
                    id: 'conv-1',
                    status: ENUM_CONVERSATION_STATUS.OPEN,
                });
                mockConversationRepository.updateEntity.mockResolvedValue({
                    id: 'conv-1',
                    status: ENUM_CONVERSATION_STATUS.RESOLVED,
                });
                mockMessageRepository.findNewest.mockResolvedValueOnce(history);

                await service.updateStatus(
                    'conv-1',
                    ENUM_CONVERSATION_STATUS.RESOLVED
                );

                expect(processor.pickUpUnanswered).not.toHaveBeenCalled();
            });

            it('adds no second note when an earlier hand-back left the same messages unanswered', async () => {
                mockMessageRepository.findNewest.mockResolvedValueOnce([
                    history[0],
                    history[1],
                    {
                        id: 'note',
                        direction: 'OUTBOUND',
                        authorType: 'SYSTEM',
                        dateSent: at('2026-12-13T08:00:59.999Z'),
                    },
                    history[2],
                    history[3],
                ]);

                await service.setBotEnabled('conv-1', true);

                expect(mockMessageRepository.create).not.toHaveBeenCalled();
                expect(processor.pickUpUnanswered).toHaveBeenCalledWith(
                    'conv-1',
                    [history[2], history[3]]
                );
            });

            it('does not hold the bot switch on a slow queue', async () => {
                jest.useFakeTimers();
                mockMessageRepository.findNewest.mockResolvedValueOnce(history);
                processor.pickUpUnanswered.mockReturnValueOnce(
                    new Promise(() => {})
                );

                const switched = service.setBotEnabled('conv-1', true);
                await jest.advanceTimersByTimeAsync(5000);

                await expect(switched).resolves.toBeDefined();
                jest.useRealTimers();
            });

            it('still switches the bot on when queueing the reply fails', async () => {
                mockMessageRepository.findNewest.mockResolvedValueOnce(history);
                processor.pickUpUnanswered.mockRejectedValueOnce(
                    new Error('edge down')
                );

                await expect(
                    service.setBotEnabled('conv-1', true)
                ).resolves.toBeDefined();
            });
        });

        it('leaves no note when the bot was already on or is switched off', async () => {
            mockConversationRepository.findOneById.mockResolvedValue({
                id: 'conv-1',
                botEnabled: true,
            });
            mockConversationRepository.updateEntity.mockResolvedValue({
                id: 'conv-1',
            });

            await service.setBotEnabled('conv-1', true);
            await service.setBotEnabled('conv-1', false);

            expect(mockMessageRepository.create).not.toHaveBeenCalled();
        });

        it('does NOT delete the AI session when the bot is already enabled (true -> true no-op)', async () => {
            const conversation = { id: 'conv-1', botEnabled: true };

            mockConversationRepository.findOneById.mockResolvedValue(
                conversation
            );
            mockConversationRepository.updateEntity.mockResolvedValue({
                ...conversation,
                botEnabled: true,
            });

            await service.setBotEnabled('conv-1', true);
            await new Promise(resolve => setImmediate(resolve));

            expect(mockChatbotAIService.deleteSession).not.toHaveBeenCalled();
        });

        it('does NOT delete the AI session when manually handing off to an operator', async () => {
            const conversation = { id: 'conv-1', botEnabled: true };

            mockConversationRepository.findOneById.mockResolvedValue(
                conversation
            );
            mockConversationRepository.updateEntity.mockResolvedValue({
                ...conversation,
                botEnabled: false,
            });

            await service.setBotEnabled('conv-1', false, 'Handling VIP myself');
            await new Promise(resolve => setImmediate(resolve));

            expect(mockChatbotAIService.deleteSession).not.toHaveBeenCalled();
        });
    });

    // A handoff tag left on the customer read to the bot as "already with
    // staff", so after a hand-back it stopped handing over new requests.
    describe('handoff tags on hand-back', () => {
        const mockTagAssignments = {
            listByCustomer: jest.fn(),
            remove: jest.fn().mockResolvedValue(null),
        };
        const assignment = (tagId: string, triggersHandoff: boolean) => ({
            tag: { id: tagId, triggersHandoff },
        });

        beforeEach(() => {
            mockModuleRef.get.mockImplementation(token =>
                token === CustomerTagAssignmentService
                    ? mockTagAssignments
                    : undefined
            );
            mockTagAssignments.listByCustomer.mockResolvedValue([
                assignment('needs-staff', true),
                assignment('vip', false),
            ]);
            mockConversationRepository.updateEntity.mockImplementation(
                async (_find, patch) => patch
            );
            mockConversationRepository.getTotal.mockResolvedValue(0);
        });

        const handedOff = (extra: object = {}) => ({
            id: 'conv-1',
            botEnabled: false,
            status: ENUM_CONVERSATION_STATUS.OPEN,
            contactPoint: { customer: { id: 'cust-1' } },
            ...extra,
        });

        it('removes only the handoff tags when staff resolve', async () => {
            mockConversationRepository.findOneById.mockResolvedValue(
                handedOff()
            );

            await service.updateStatus(
                'conv-1',
                ENUM_CONVERSATION_STATUS.RESOLVED
            );

            expect(mockTagAssignments.remove).toHaveBeenCalledTimes(1);
            expect(mockTagAssignments.remove).toHaveBeenCalledWith(
                'cust-1',
                'needs-staff',
                undefined,
                expect.objectContaining({ conversationId: 'conv-1' })
            );
        });

        it('removes the handoff tags when staff switch the bot back on', async () => {
            mockConversationRepository.findOneById.mockResolvedValue(
                handedOff()
            );

            await service.setBotEnabled('conv-1', true);

            expect(mockTagAssignments.remove).toHaveBeenCalledWith(
                'cust-1',
                'needs-staff',
                undefined,
                expect.anything()
            );
        });

        it('keeps the tags when the bot is switched off or was already on', async () => {
            mockConversationRepository.findOneById.mockResolvedValue(
                handedOff({ botEnabled: true })
            );

            await service.setBotEnabled('conv-1', true);
            await service.setBotEnabled('conv-1', false);

            expect(mockTagAssignments.remove).not.toHaveBeenCalled();
        });

        it('still resolves when removing a tag fails', async () => {
            mockConversationRepository.findOneById.mockResolvedValue(
                handedOff()
            );
            mockTagAssignments.remove.mockRejectedValueOnce(new Error('db'));

            await expect(
                service.updateStatus(
                    'conv-1',
                    ENUM_CONVERSATION_STATUS.RESOLVED
                )
            ).resolves.toBeDefined();
        });

        it('removes the other handoff tags when one removal fails', async () => {
            mockConversationRepository.findOneById.mockResolvedValue(
                handedOff()
            );
            mockTagAssignments.listByCustomer.mockResolvedValue([
                assignment('needs-staff', true),
                assignment('new-order', true),
            ]);
            mockTagAssignments.remove.mockRejectedValueOnce(new Error('db'));

            await service.updateStatus(
                'conv-1',
                ENUM_CONVERSATION_STATUS.RESOLVED
            );

            expect(mockTagAssignments.remove).toHaveBeenCalledWith(
                'cust-1',
                'new-order',
                undefined,
                expect.anything()
            );
        });

        it('keeps the tags while another conversation of the customer waits for staff', async () => {
            mockConversationRepository.findOneById.mockResolvedValue(
                handedOff()
            );
            mockConversationRepository.getTotal.mockResolvedValue(1);

            await service.updateStatus(
                'conv-1',
                ENUM_CONVERSATION_STATUS.RESOLVED
            );

            expect(mockTagAssignments.remove).not.toHaveBeenCalled();
            expect(mockConversationRepository.getTotal).toHaveBeenCalledWith(
                expect.objectContaining({
                    id: { $ne: 'conv-1' },
                    contactPoint: { customer: 'cust-1' },
                    handoffAt: { $ne: null },
                })
            );
        });

        it('still hands back when the conversation has no customer', async () => {
            mockConversationRepository.findOneById.mockResolvedValue(
                handedOff({ contactPoint: null })
            );

            await service.setBotEnabled('conv-1', true);

            expect(mockTagAssignments.remove).not.toHaveBeenCalled();
            expect(mockMessageRepository.create).toHaveBeenCalledWith(
                handledNote()
            );
        });
    });

    describe('triggerHandoff', () => {
        it('should turn the bot off, stamp handoffAt, and notify operators', async () => {
            const conversation = { id: 'conv-1', botEnabled: true };

            mockConversationRepository.updateEntity.mockResolvedValue({
                ...conversation,
                botEnabled: false,
                handoffAt: new Date(),
                handoffReason: 'fallback_threshold',
            });
            mockWorkspaceMemberRepository.findActiveByWorkspace.mockResolvedValue(
                [
                    {
                        user: { id: 'user-1' },
                        workspace: { slug: 'acme' },
                        role: {
                            isActive: true,
                            permissions: [{ subject: 'CONVERSATION' }],
                        },
                    },
                ]
            );
            mockNotificationService.createHandoff.mockResolvedValue({});

            await service.triggerHandoff(
                conversation as any,
                'workspace-1',
                'fallback_threshold',
                'vi'
            );

            const [, patch] =
                mockConversationRepository.updateEntity.mock.calls[0];
            expect(patch.botEnabled).toBe(false);
            expect(patch.handoffAt).toBeInstanceOf(Date);
            // A handoff on a resolved conversation must not hide under the
            // Resolved pill: it waits for staff, so it is open.
            expect(patch.status).toBe(ENUM_CONVERSATION_STATUS.OPEN);
            expect(patch.resolvedAt).toBeNull();
            expect(mockNotificationService.createHandoff).toHaveBeenCalledTimes(
                1
            );
            expect(mockNotificationService.createHandoff).toHaveBeenCalledWith(
                'user-1',
                expect.objectContaining({ language: 'vi' })
            );
        });

        it('also emails the team, once the brief for staff is written', async () => {
            const queue = jest.fn().mockResolvedValue(undefined);
            mockModuleRef.get.mockReturnValue({ queue });
            const handoffAt = new Date('2026-12-14T07:00:00.000Z');
            mockConversationRepository.updateEntity.mockResolvedValue({
                id: 'conv-1',
                handoffAt,
            });
            mockWorkspaceMemberRepository.findActiveByWorkspace.mockResolvedValue(
                []
            );

            await service.triggerHandoff(
                { id: 'conv-1' } as any,
                'workspace-1',
                'keyword_trigger',
                'vi'
            );

            expect(queue).toHaveBeenCalledWith(
                'conv-1',
                `h${handoffAt.getTime()}`,
                {
                    workspaceId: 'workspace-1',
                    reason: 'keyword_trigger',
                    language: 'vi',
                }
            );
            const [, patch] =
                mockConversationRepository.updateEntity.mock.calls[0];
            // A new handover gets its own brief.
            expect(patch.handoffBrief).toBeNull();
            mockModuleRef.get.mockReset();
        });

        it('keeps the brief staff read when a handover triggers again', async () => {
            const queue = jest.fn().mockResolvedValue(undefined);
            mockModuleRef.get.mockReturnValue({ queue });
            mockConversationRepository.updateEntity.mockResolvedValue({
                id: 'conv-1',
                handoffAt: new Date(),
            });
            mockWorkspaceMemberRepository.findActiveByWorkspace.mockResolvedValue(
                []
            );

            await service.triggerHandoff(
                { id: 'conv-1', handoffAt: new Date() } as any,
                'workspace-1',
                'tag_trigger',
                'vi'
            );

            const [, patch] =
                mockConversationRepository.updateEntity.mock.calls[0];
            expect(patch).not.toHaveProperty('handoffBrief');
            mockModuleRef.get.mockReset();
        });

        // The dashboard's handoff rate counts these rows: the conversation's
        // own handoff fields are cleared once staff resolve it.
        it('logs the handoff in the activity log as done by the bot', async () => {
            mockConversationRepository.updateEntity.mockResolvedValue({
                id: 'conv-1',
            });
            mockWorkspaceMemberRepository.findActiveByWorkspace.mockResolvedValue(
                []
            );

            await service.triggerHandoff(
                { id: 'conv-1', senderName: 'Lan' } as any,
                'workspace-1',
                'tag_trigger',
                'vi',
                'tag-1'
            );

            expect(
                mockActivityService.createByBotWithWorkspace
            ).toHaveBeenCalledWith('workspace-1', {
                action: 'conversation_handoff',
                subject: 'CONVERSATION',
                metadata: {
                    id: 'conv-1',
                    name: 'Lan',
                    reason: 'tag_trigger',
                    tagId: 'tag-1',
                },
            });
        });

        // The real repository finds the entity in the identity map and
        // assigns the patch onto the same object the caller passed, so
        // `handoffAt` is already set by the time the activity is written.
        // Checking it after the update logged no handoff on prod (24 handed
        // over, dashboard said 0).
        it('logs a first handoff even though the update stamps the same entity', async () => {
            const conversation: Record<string, unknown> = {
                id: 'conv-1',
                senderName: 'Lan',
            };
            mockConversationRepository.updateEntity.mockImplementation(
                async (_find: unknown, patch: Record<string, unknown>) =>
                    Object.assign(conversation, patch)
            );
            mockWorkspaceMemberRepository.findActiveByWorkspace.mockResolvedValue(
                []
            );

            await service.triggerHandoff(
                conversation as any,
                'workspace-1',
                'keyword_trigger'
            );

            expect(
                mockActivityService.createByBotWithWorkspace
            ).toHaveBeenCalledTimes(1);
        });

        // A row is one handoff episode: a tag rule or a guardrail can trigger
        // again while staff already have the conversation.
        it('does not log another handoff while one is already open', async () => {
            mockConversationRepository.updateEntity.mockResolvedValue({
                id: 'conv-1',
            });
            mockWorkspaceMemberRepository.findActiveByWorkspace.mockResolvedValue(
                []
            );

            await service.triggerHandoff(
                { id: 'conv-1', handoffAt: new Date() } as any,
                'workspace-1',
                'tag_trigger'
            );

            expect(
                mockActivityService.createByBotWithWorkspace
            ).not.toHaveBeenCalled();
        });

        it('still hands over when the activity log write fails', async () => {
            mockConversationRepository.updateEntity.mockResolvedValue({
                id: 'conv-1',
            });
            mockWorkspaceMemberRepository.findActiveByWorkspace.mockResolvedValue(
                []
            );
            mockActivityService.createByBotWithWorkspace.mockRejectedValueOnce(
                new Error('db down')
            );

            await expect(
                service.triggerHandoff(
                    { id: 'conv-1' } as any,
                    'workspace-1',
                    'keyword_trigger'
                )
            ).resolves.toEqual({ id: 'conv-1' });
        });
    });

    // Returns the keyword that matched and where it came from: only the
    // default list is checked with the decision model, an owner's own keyword
    // (a topic they route to staff) always hands off.
    describe('detectHandoffKeywords', () => {
        it('returns a default keyword that matched', () => {
            expect(
                service.detectHandoffKeywords('I want to speak to a human', [])
            ).toEqual({ keyword: 'human', source: 'default' });
            expect(
                service.detectHandoffKeywords('I need customer service', [])
            ).toEqual({ keyword: 'customer service', source: 'default' });
        });

        it("returns the owner's keyword as custom", () => {
            expect(
                service.detectHandoffKeywords('Mình muốn đổi trả đơn hôm qua', [
                    'đổi trả',
                ])
            ).toEqual({ keyword: 'đổi trả', source: 'custom' });
        });

        it("prefers the owner's keyword when both match", () => {
            expect(
                service.detectHandoffKeywords(
                    'Nhân viên ơi, mình muốn khiếu nại',
                    ['khiếu nại']
                )
            ).toEqual({ keyword: 'khiếu nại', source: 'custom' });
        });

        it('returns null for a message with no keyword', () => {
            expect(
                service.detectHandoffKeywords('What are your store hours?', [])
            ).toBeNull();
        });

        it('matches case-insensitively', () => {
            expect(service.detectHandoffKeywords('I WANT A HUMAN', [])).toEqual(
                { keyword: 'human', source: 'default' }
            );
        });

        // #617: customers type Vietnamese without diacritics.
        it("matches the owner's accented keyword in unaccented text", () => {
            expect(
                service.detectHandoffKeywords('Cho minh gap nhan vien voi a', [
                    'khiếu nại',
                    'gặp nhân viên',
                ])
            ).toEqual({ keyword: 'gặp nhân viên', source: 'custom' });
        });

        it("matches the owner's unaccented keyword in accented text", () => {
            expect(
                service.detectHandoffKeywords('Cho mình gặp nhân viên với ạ', [
                    'gap nhan vien',
                ])
            ).toEqual({ keyword: 'gap nhan vien', source: 'custom' });
        });

        it('matches a built-in accented keyword in unaccented text', () => {
            expect(
                service.detectHandoffKeywords(
                    'Cho minh gap nhan vien voi a',
                    []
                )
            ).toEqual({ keyword: 'nhân viên', source: 'default' });
        });

        it('returns null for an empty message', () => {
            expect(service.detectHandoffKeywords('', [])).toBeNull();
        });
    });

    describe('reopenIfResolved', () => {
        it('reopens a resolved conversation for the bot', async () => {
            const conversation: any = {
                id: 'conv-1',
                status: ENUM_CONVERSATION_STATUS.RESOLVED,
                botEnabled: false,
                handoffAt: new Date(),
                resolvedAt: new Date(),
            };
            const updateStatus = jest
                .spyOn(service, 'updateStatus')
                .mockResolvedValue({
                    id: 'conv-1',
                    status: ENUM_CONVERSATION_STATUS.OPEN,
                    botEnabled: true,
                    handoffAt: null,
                    handoffReason: null,
                    fallbackCount: 0,
                    resolvedAt: null,
                } as any);

            await service.reopenIfResolved(conversation);

            expect(updateStatus).toHaveBeenCalledWith(
                'conv-1',
                ENUM_CONVERSATION_STATUS.OPEN
            );
            expect(conversation).toMatchObject({
                status: ENUM_CONVERSATION_STATUS.OPEN,
                botEnabled: true,
                handoffAt: null,
                resolvedAt: null,
            });
        });

        it('leaves an open conversation alone', async () => {
            const updateStatus = jest.spyOn(service, 'updateStatus');

            await service.reopenIfResolved({
                id: 'conv-1',
                status: ENUM_CONVERSATION_STATUS.OPEN,
                botEnabled: false,
            } as any);

            expect(updateStatus).not.toHaveBeenCalled();
        });
    });

    describe('updateStatus', () => {
        it('should set resolvedAt and reset to a clean slate when resolving', async () => {
            const conversation = {
                id: 'conv-1',
                status: ENUM_CONVERSATION_STATUS.OPEN,
                botEnabled: false,
            };

            mockConversationRepository.findOneById.mockResolvedValue(
                conversation
            );
            mockConversationRepository.updateEntity.mockResolvedValue({
                ...conversation,
                status: ENUM_CONVERSATION_STATUS.RESOLVED,
                resolvedAt: new Date(),
                botEnabled: true,
            });

            const result = await service.updateStatus(
                'conv-1',
                ENUM_CONVERSATION_STATUS.RESOLVED
            );

            expect(
                mockConversationRepository.updateEntity
            ).toHaveBeenCalledWith(
                { id: 'conv-1' },
                expect.objectContaining({
                    status: ENUM_CONVERSATION_STATUS.RESOLVED,
                    botEnabled: true,
                    handoffAt: null,
                    handoffReason: null,
                    fallbackCount: 0,
                })
            );
            expect(result.status).toBe(ENUM_CONVERSATION_STATUS.RESOLVED);
        });

        it('leaves a handled note for the bot when resolving', async () => {
            mockConversationRepository.findOneById.mockResolvedValue({
                id: 'conv-1',
                status: ENUM_CONVERSATION_STATUS.OPEN,
            });
            mockConversationRepository.updateEntity.mockResolvedValue({
                id: 'conv-1',
                status: ENUM_CONVERSATION_STATUS.RESOLVED,
            });

            await service.updateStatus(
                'conv-1',
                ENUM_CONVERSATION_STATUS.RESOLVED
            );

            expect(mockMessageRepository.create).toHaveBeenCalledWith(
                handledNote()
            );
        });

        it('leaves one note when staff switch the bot on and then resolve', async () => {
            mockConversationRepository.findOneById.mockResolvedValue({
                id: 'conv-1',
                status: ENUM_CONVERSATION_STATUS.OPEN,
            });
            mockConversationRepository.updateEntity.mockResolvedValue({
                id: 'conv-1',
            });
            mockMessageRepository.findNewest.mockResolvedValueOnce([
                { authorType: 'SYSTEM' },
            ]);

            await service.updateStatus(
                'conv-1',
                ENUM_CONVERSATION_STATUS.RESOLVED
            );

            expect(mockMessageRepository.findNewest).toHaveBeenCalledWith(
                { conversation: 'conv-1', deletedAt: null },
                expect.any(Number)
            );
            expect(mockMessageRepository.create).not.toHaveBeenCalled();
        });

        it('leaves no note when reopening', async () => {
            mockConversationRepository.findOneById.mockResolvedValue({
                id: 'conv-1',
                status: ENUM_CONVERSATION_STATUS.RESOLVED,
            });
            mockConversationRepository.updateEntity.mockResolvedValue({
                id: 'conv-1',
                status: ENUM_CONVERSATION_STATUS.OPEN,
            });

            await service.updateStatus('conv-1', ENUM_CONVERSATION_STATUS.OPEN);

            expect(mockMessageRepository.create).not.toHaveBeenCalled();
        });

        it('should clear resolvedAt and re-enable the bot when reopening', async () => {
            const conversation = {
                id: 'conv-1',
                status: ENUM_CONVERSATION_STATUS.RESOLVED,
                botEnabled: true,
            };

            mockConversationRepository.findOneById.mockResolvedValue(
                conversation
            );
            mockConversationRepository.updateEntity.mockResolvedValue({
                ...conversation,
                status: ENUM_CONVERSATION_STATUS.OPEN,
                resolvedAt: null,
            });

            await service.updateStatus('conv-1', ENUM_CONVERSATION_STATUS.OPEN);

            expect(
                mockConversationRepository.updateEntity
            ).toHaveBeenCalledWith(
                { id: 'conv-1' },
                expect.objectContaining({
                    status: ENUM_CONVERSATION_STATUS.OPEN,
                    resolvedAt: null,
                    botEnabled: true,
                    fallbackCount: 0,
                })
            );
        });

        it('should delete the AI session on any lifecycle change', async () => {
            const conversation = {
                id: 'conv-1',
                status: ENUM_CONVERSATION_STATUS.OPEN,
                botEnabled: true,
            };

            mockConversationRepository.findOneById.mockResolvedValue(
                conversation
            );
            mockConversationRepository.updateEntity.mockResolvedValue({
                ...conversation,
                status: ENUM_CONVERSATION_STATUS.RESOLVED,
            });

            await service.updateStatus(
                'conv-1',
                ENUM_CONVERSATION_STATUS.RESOLVED
            );

            // Allow the fire-and-forget deleteSession to settle
            await new Promise(resolve => setImmediate(resolve));

            expect(mockChatbotAIService.deleteSession).toHaveBeenCalledWith(
                'conv-1'
            );
        });

        it('should still return the updated conversation when AI session deletion fails', async () => {
            const conversation = {
                id: 'conv-1',
                status: ENUM_CONVERSATION_STATUS.OPEN,
            };
            const updated = {
                ...conversation,
                status: ENUM_CONVERSATION_STATUS.RESOLVED,
            };

            mockConversationRepository.findOneById.mockResolvedValue(
                conversation
            );
            mockConversationRepository.updateEntity.mockResolvedValue(updated);
            mockChatbotAIService.deleteSession.mockRejectedValue(
                new Error('AI backend unreachable')
            );

            const result = await service.updateStatus(
                'conv-1',
                ENUM_CONVERSATION_STATUS.RESOLVED
            );
            await new Promise(resolve => setImmediate(resolve));

            expect(result).toEqual(updated);
        });

        it('should throw NotFoundException when conversation not found', async () => {
            mockConversationRepository.findOneById.mockResolvedValue(null);

            await expect(
                service.updateStatus(
                    'conv-nonexistent',
                    ENUM_CONVERSATION_STATUS.RESOLVED
                )
            ).rejects.toThrow();
        });
    });

    describe('recordFallback', () => {
        it('should increment fallback count and trigger when threshold reached', async () => {
            const conversation = {
                id: 'conv-1',
                fallbackCount: 2,
                status: ENUM_CONVERSATION_STATUS.OPEN,
            };

            mockConversationRepository.findByChatbotAccountSender.mockResolvedValue(
                conversation
            );
            mockConversationRepository.create.mockResolvedValue(conversation);
            mockConversationRepository.updateEntity.mockResolvedValue({
                ...conversation,
                fallbackCount: 3,
            });

            const { triggered, conversation: conv } =
                await service.recordFallback(
                    'chatbot-1',
                    'account-1',
                    'sender-1',
                    3 // threshold
                );

            expect(triggered).toBe(true);
            expect(conv.fallbackCount).toBe(3);
        });

        it('should not trigger when below threshold', async () => {
            const conversation = {
                id: 'conv-1',
                fallbackCount: 1,
                status: ENUM_CONVERSATION_STATUS.OPEN,
            };

            mockConversationRepository.findByChatbotAccountSender.mockResolvedValue(
                conversation
            );
            mockConversationRepository.updateEntity.mockResolvedValue({
                ...conversation,
                fallbackCount: 2,
            });

            const { triggered } = await service.recordFallback(
                'chatbot-1',
                'account-1',
                'sender-1',
                3 // threshold
            );

            expect(triggered).toBe(false);
        });
    });

    // #288: tell the team about a tagged customer without a handoff.
    describe('notifyTeam', () => {
        it('notifies every member who can read conversations and emails the team, leaving the bot on', async () => {
            const send = jest.fn().mockResolvedValue(undefined);
            mockModuleRef.get.mockReturnValue({ send });
            const role = {
                isActive: true,
                permissions: [{ subject: 'CONVERSATION' }],
            };
            mockWorkspaceMemberRepository.findActiveByWorkspace.mockResolvedValue(
                [
                    {
                        user: { id: 'user-1' },
                        workspace: { slug: 'acme' },
                        role,
                    },
                    {
                        user: { id: 'user-2' },
                        workspace: { slug: 'acme' },
                        role,
                    },
                ]
            );
            mockNotificationService.createTagNotice.mockResolvedValue({});

            await service.notifyTeam(
                { id: 'conv-1' } as any,
                'workspace-1',
                'Order placed',
                'vi'
            );

            expect(
                mockConversationRepository.updateEntity
            ).not.toHaveBeenCalled();
            expect(
                mockNotificationService.createTagNotice
            ).toHaveBeenCalledTimes(2);
            expect(
                mockNotificationService.createTagNotice
            ).toHaveBeenCalledWith('user-1', {
                conversationId: 'conv-1',
                workspaceId: 'workspace-1',
                workspaceSlug: 'acme',
                tagName: 'Order placed',
                language: 'vi',
            });
            expect(send).toHaveBeenCalledWith(
                'conv-1',
                'workspace-1',
                'tag_notice',
                'vi',
                'Order placed'
            );
            mockModuleRef.get.mockReset();
        });
    });

    describe('notifyOperators', () => {
        const reader = {
            isActive: true,
            permissions: [{ subject: 'CONVERSATION' }],
        };

        it('should create notifications for all active workspace members who can read conversations', async () => {
            const members = [
                {
                    user: { id: 'user-1' },
                    workspace: { slug: 'acme' },
                    role: reader,
                },
                {
                    user: { id: 'user-2' },
                    workspace: { slug: 'acme' },
                    role: reader,
                },
            ];

            mockWorkspaceMemberRepository.findActiveByWorkspace.mockResolvedValue(
                members
            );
            mockNotificationService.createHandoff.mockResolvedValue({});

            await service.notifyOperators(
                'conv-1',
                'workspace-1',
                'keyword_trigger'
            );

            expect(
                mockWorkspaceMemberRepository.findActiveByWorkspace
            ).toHaveBeenCalledWith('workspace-1');
            expect(mockNotificationService.createHandoff).toHaveBeenCalledTimes(
                2
            );
            expect(mockNotificationService.createHandoff).toHaveBeenCalledWith(
                'user-1',
                {
                    conversationId: 'conv-1',
                    workspaceId: 'workspace-1',
                    workspaceSlug: 'acme',
                    reason: 'keyword_trigger',
                }
            );
        });

        // #658 Q14 (CONV-C17): an alert is only useful to someone who can
        // open the conversation it points at.
        it('skips members whose role cannot read conversations', async () => {
            mockWorkspaceMemberRepository.findActiveByWorkspace.mockResolvedValue(
                [
                    {
                        user: { id: 'user-1' },
                        workspace: { slug: 'acme' },
                        role: {
                            isActive: true,
                            permissions: [{ subject: 'MARKETING' }],
                        },
                    },
                    {
                        user: { id: 'user-2' },
                        workspace: { slug: 'acme' },
                        role: {
                            isActive: false,
                            permissions: [{ subject: 'CONVERSATION' }],
                        },
                    },
                    {
                        user: { id: 'user-3' },
                        workspace: { slug: 'acme' },
                        role: reader,
                    },
                ]
            );
            mockNotificationService.createHandoff.mockResolvedValue({});

            await service.notifyOperators(
                'conv-1',
                'workspace-1',
                'keyword_trigger'
            );

            expect(mockNotificationService.createHandoff).toHaveBeenCalledTimes(
                1
            );
            expect(mockNotificationService.createHandoff).toHaveBeenCalledWith(
                'user-3',
                expect.anything()
            );
        });

        it('should handle case with no workspace members gracefully', async () => {
            mockWorkspaceMemberRepository.findActiveByWorkspace.mockResolvedValue(
                []
            );
            await service.notifyOperators(
                'conv-1',
                'workspace-1',
                'Test reason'
            );

            expect(
                mockNotificationService.createHandoff
            ).not.toHaveBeenCalled();
        });
    });

    describe('mapGet', () => {
        it('returns the staff brief in the conversation, not in the inbox list', () => {
            const handoffBrief = {
                needs: 'Đổi đơn',
                given: '',
                promised: '',
                unanswered: [],
                writtenAt: '2026-12-14T07:03:00.000Z',
                untilAt: '2026-12-14T07:02:00.000Z',
            };
            const entity = {
                id: 'conv-1',
                senderId: 'sender-1',
                status: ENUM_CONVERSATION_STATUS.OPEN,
                fallbackCount: 0,
                handoffAt: new Date(),
                handoffBrief,
            };

            expect(service.mapGet(entity as any).handoffBrief).toEqual(
                handoffBrief
            );
            expect(
                service.mapList([entity as any])[0].handoffBrief
            ).toBeUndefined();
        });

        it('should transform a ConversationEntity to ConversationGetResponseDto', () => {
            const lastMessageAt = new Date('2026-01-02T03:04:05Z');
            const entity = {
                id: 'conv-1',
                senderId: 'sender-1',
                status: ENUM_CONVERSATION_STATUS.OPEN,
                fallbackCount: 0,
                handoffAt: null,
                resolvedAt: null,
                lastMessageAt,
                handoffReason: null,
            };

            const result = service.mapGet(entity as any);
            expect(result).toBeInstanceOf(ConversationGetResponseDto);
            expect(result).toMatchObject({
                id: 'conv-1',
                senderId: 'sender-1',
                status: ENUM_CONVERSATION_STATUS.OPEN,
                fallbackCount: 0,
                lastMessageAt,
            });
            // No customer was loaded, so the detail response has none.
            expect(result.customerId).toBeUndefined();
        });

        it('names the sender after the customer when the platform gave none', () => {
            const loaded = <T extends object>(value: T) => ({
                ...value,
                isInitialized: () => true,
            });
            const result = service.mapGet({
                id: 'conv-1',
                senderId: 'visitor-uuid',
                status: ENUM_CONVERSATION_STATUS.OPEN,
                fallbackCount: 0,
                contactPoint: loaded({
                    customer: loaded({ id: 'cus-1', name: 'Lan' }),
                }),
            } as any);
            expect(result.senderName).toBe('Lan');
            expect(result.customerId).toBe('cus-1');
        });

        it('says whether the channel can quote a message in a reply', () => {
            const adapter = (replyTo?: boolean) => ({
                capabilities: { reactions: { outbound: false }, replyTo },
            });
            const map = (replyTo?: boolean) => {
                mockModuleRef.get.mockReturnValue({
                    get: () => adapter(replyTo),
                });
                return service.mapGet({
                    id: 'conv-1',
                    senderId: 's',
                    status: ENUM_CONVERSATION_STATUS.OPEN,
                    fallbackCount: 0,
                    account: {
                        type: 'FACEBOOK_PAGE',
                        isInitialized: () => true,
                    },
                } as any);
            };
            expect(map(true).canReplyTo).toBe(true);
            expect(map(undefined).canReplyTo).toBe(false);
            mockModuleRef.get.mockReset();
        });
    });

    describe('mapList', () => {
        it('should transform an array of ConversationEntity to ConversationGetResponseDto[]', () => {
            const entities = [
                {
                    id: 'conv-1',
                    senderId: 'sender-1',
                    status: ENUM_CONVERSATION_STATUS.OPEN,
                    fallbackCount: 0,
                },
                {
                    id: 'conv-2',
                    senderId: 'sender-2',
                    status: ENUM_CONVERSATION_STATUS.OPEN,
                    botEnabled: false,
                    fallbackCount: 3,
                },
            ];

            const result = service.mapList(entities as any);
            expect(result).toHaveLength(2);
        });

        it('should return empty array for empty input', () => {
            const result = service.mapList([]);
            expect(result).toHaveLength(0);
        });

        it('carries the customer id the list query loaded, like mapGet', () => {
            const loaded = <T extends object>(value: T) => ({
                ...value,
                isInitialized: () => true,
            });
            const [linked, anonymous] = service.mapList([
                {
                    id: 'conv-1',
                    senderId: 's',
                    status: ENUM_CONVERSATION_STATUS.OPEN,
                    fallbackCount: 0,
                    contactPoint: loaded({ customer: loaded({ id: 'cus-1' }) }),
                },
                {
                    id: 'conv-2',
                    senderId: 's',
                    status: ENUM_CONVERSATION_STATUS.OPEN,
                    fallbackCount: 0,
                },
            ] as any);
            expect(linked.customerId).toBe('cus-1');
            expect(anonymous.customerId).toBeUndefined();
        });

        const buildConversation = (id: string) =>
            ({
                id,
                senderId: 's',
                status: ENUM_CONVERSATION_STATUS.OPEN,
                botEnabled: true,
                fallbackCount: 0,
                handoffAt: null,
                resolvedAt: null,
                lastMessageAt: new Date(),
                handoffReason: null,
                chatbot: { id: 'cb' },
            }) as any;

        it('attaches unreadCount from the map', () => {
            const dtos = service.mapList(
                [buildConversation('c1'), buildConversation('c2')],
                new Map([
                    ['c1', 5],
                    ['c2', 0],
                ])
            );
            expect(dtos[0].unreadCount).toBe(5);
            expect(dtos[1].unreadCount).toBe(0);
        });

        it('defaults to 0 when conversation id is not in the map', () => {
            const dtos = service.mapList(
                [buildConversation('c3')],
                new Map([['c1', 5]])
            );
            expect(dtos[0].unreadCount).toBe(0);
        });

        it('defaults to 0 when unreadCounts is not provided', () => {
            const dtos = service.mapList([buildConversation('c1')]);
            expect(dtos[0].unreadCount).toBe(0);
        });

        // A loaded MikroORM reference; plain objects need the helper the
        // service checks before reading through a relation.
        const loaded = <T extends object>(value: T) => ({
            ...value,
            isInitialized: () => true,
        });

        // #257: a website visitor has no platform profile, so the inbox
        // showed the raw visitor UUID. The customer's own name fills in.
        it("falls back to the customer's name when the sender has none", () => {
            const dtos = service.mapList([
                {
                    ...buildConversation('c1'),
                    contactPoint: loaded({
                        customer: loaded({ id: 'cus-1', name: 'Lan' }),
                    }),
                },
            ]);
            expect(dtos[0].senderName).toBe('Lan');
        });

        it('keeps the platform name over the customer name', () => {
            const dtos = service.mapList([
                {
                    ...buildConversation('c1'),
                    senderName: 'Lan Nguyen',
                    contactPoint: loaded({
                        customer: loaded({ id: 'cus-1', name: 'Lan' }),
                    }),
                },
            ]);
            expect(dtos[0].senderName).toBe('Lan Nguyen');
        });

        it('leaves the name empty when neither has one', () => {
            const dtos = service.mapList([
                {
                    ...buildConversation('c1'),
                    contactPoint: loaded({
                        customer: loaded({ id: 'cus-1', name: null }),
                    }),
                },
            ]);
            expect(dtos[0].senderName).toBeUndefined();
        });
    });

    describe('countWaiting', () => {
        it('adds up Chờ bạn per channel and per agent for the second sidebar', async () => {
            mockConversationRepository.countWaitingByChannel.mockResolvedValue([
                { accountId: 'acc-1', chatbotId: 'bot-1', count: 3 },
                { accountId: 'acc-2', chatbotId: 'bot-1', count: 1 },
                { accountId: 'acc-1', chatbotId: 'bot-2', count: 2 },
            ]);

            const counts = await service.countWaiting('ws-1');

            expect(
                mockConversationRepository.countWaitingByChannel
            ).toHaveBeenCalledWith('ws-1');
            expect(counts).toEqual({
                waiting: 6,
                accounts: [
                    { id: 'acc-1', waiting: 5 },
                    { id: 'acc-2', waiting: 1 },
                ],
                chatbots: [
                    { id: 'bot-1', waiting: 4 },
                    { id: 'bot-2', waiting: 2 },
                ],
            });
        });

        it('keeps the same order whatever order the database returns rows in', async () => {
            mockConversationRepository.countWaitingByChannel.mockResolvedValue([
                { accountId: 'acc-2', chatbotId: 'bot-2', count: 1 },
                { accountId: 'acc-1', chatbotId: 'bot-1', count: 2 },
            ]);

            const counts = await service.countWaiting('ws-1');

            expect(counts.accounts.map(({ id }) => id)).toEqual([
                'acc-1',
                'acc-2',
            ]);
            expect(counts.chatbots.map(({ id }) => id)).toEqual([
                'bot-1',
                'bot-2',
            ]);
        });
    });
});
