import { MessageMediaService } from '../../../src/modules/conversation/services/message-media.service';
import {
    NotFoundException,
    UnprocessableEntityException,
} from '@nestjs/common';
import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import {
    ENUM_MESSAGE_AUTHOR,
    ENUM_MESSAGE_DIRECTION,
    ENUM_MESSAGE_STATUS,
} from '../../../src/modules/conversation/enums/message.enum';
import { ConversationEntity } from '../../../src/modules/conversation/repository/entities/conversation.entity';
import { MessageEntity } from '../../../src/modules/conversation/repository/entities/message.entity';
import { ConversationMessagingService } from '../../../src/modules/conversation/services/conversation-messaging.service';
import { ENUM_MCP_PROVIDER } from '../../../src/modules/tool/enums/mcp-provider.enum';
import { ENUM_TOOL_INVOCATION_STATUS } from '../../../src/modules/tool/enums/tool-invocation-status.enum';
import { ENUM_TOOL_KIND } from '../../../src/modules/tool/enums/tool-kind.enum';
import { ToolInvocationEntity } from '../../../src/modules/tool/repository/entities/tool-invocation.entity';
import { ConversationActivityEntity } from '../../../src/modules/conversation/repository/entities/conversation-activity.entity';
import { ENUM_CONVERSATION_ACTIVITY_KIND } from '../../../src/modules/conversation/enums/conversation-activity.enum';

const mockS3 = {
    signGetUrl: jest.fn(async (key: string) => `https://s3/${key}?sig`),
    checkItem: jest.fn(),
};

describe('ConversationMessagingService', () => {
    let service: ConversationMessagingService;

    const mockConversationRepository = {
        findOneById: jest.fn(),
        findOneByIdInWorkspace: jest.fn(),
    };

    const mockMessageRepository = {
        insertPendingOutbound: jest.fn(),
        markOutboundSent: jest.fn(),
        markOutboundFailed: jest.fn(),
        findByConversation: jest.fn(),
        countByConversation: jest.fn().mockResolvedValue(0),
        findOne: jest.fn(),
        applyReaction: jest.fn(),
    };

    const mockAdapter = {
        type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
        sendMessage: jest.fn(),
        addReaction: jest.fn(),
        capabilities: {
            reactions: {
                inbound: true,
                outbound: true,
                unreact: undefined as boolean | undefined,
            },
            replyTo: true,
        },
    };

    const mockPlatformRegistry = {
        get: jest.fn(() => mockAdapter),
    };

    const mockUserRepository = {
        find: jest.fn(),
    };

    const mockToolInvocationRepository = {
        find: jest.fn().mockResolvedValue([]),
    };

    const buildService = () =>
        new ConversationMessagingService(
            mockConversationRepository as any,
            mockMessageRepository as any,
            mockUserRepository as any,
            mockToolInvocationRepository as any,
            { get: jest.fn(() => mockPlatformRegistry) } as any,
            new MessageMediaService(mockS3 as any),
            {} as any
        );

    const facebookAccount = {
        id: 'account-1',
        externalId: 'page-123',
        type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
        accessToken: 'page-access-token',
    };

    const conversation = {
        id: 'conv-1',
        senderId: 'user-psid-456',
        account: facebookAccount,
    };

    const workspaceId = 'workspace-1';

    beforeEach(() => {
        jest.clearAllMocks();

        service = buildService();

        mockPlatformRegistry.get.mockReturnValue(mockAdapter);
        mockAdapter.capabilities.reactions.outbound = true;
        mockAdapter.capabilities.reactions.unreact = undefined;
        mockAdapter.capabilities.replyTo = true;
    });

    describe('sendOperatorReply', () => {
        it('should save a pending message, deliver via adapter, and mark it sent', async () => {
            const clientNonce = 'some-uuid';
            const platformMessageId = 'mid.abc123';

            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                conversation
            );
            mockMessageRepository.insertPendingOutbound.mockResolvedValue({
                id: 'msg-1',
                clientNonce,
                status: ENUM_MESSAGE_STATUS.PENDING,
                authorType: ENUM_MESSAGE_AUTHOR.OPERATOR,
                text: 'Hello from operator',
            });
            mockAdapter.sendMessage.mockResolvedValue({
                externalId: platformMessageId,
            });
            mockMessageRepository.markOutboundSent.mockResolvedValue(undefined);

            const result = await service.sendOperatorReply(
                'conv-1',
                workspaceId,
                'operator-user-id',
                'Hello from operator'
            );

            expect(
                mockConversationRepository.findOneByIdInWorkspace
            ).toHaveBeenCalledWith('conv-1', workspaceId, {
                populate: ['account'],
            });
            expect(mockPlatformRegistry.get).toHaveBeenCalledWith(
                ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE
            );
            expect(mockAdapter.sendMessage).toHaveBeenCalledWith(
                facebookAccount,
                'user-psid-456',
                {
                    content: { kind: 'text', text: 'Hello from operator' },
                    fallbackText: 'Hello from operator',
                }
            );

            expect(
                mockMessageRepository.insertPendingOutbound
            ).toHaveBeenCalledWith(
                'conv-1',
                expect.any(String),
                expect.objectContaining({
                    authorType: ENUM_MESSAGE_AUTHOR.OPERATOR,
                    authorId: 'operator-user-id',
                    text: 'Hello from operator',
                })
            );
            expect(mockMessageRepository.markOutboundSent).toHaveBeenCalledWith(
                expect.any(String),
                platformMessageId
            );

            expect(result.status).toBe(ENUM_MESSAGE_STATUS.SENT);
            expect(result.externalId).toBe(platformMessageId);
        });

        it('should mark the message as failed and throw when the platform send fails', async () => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                conversation
            );
            mockMessageRepository.insertPendingOutbound.mockResolvedValue({
                id: 'msg-1',
                status: ENUM_MESSAGE_STATUS.PENDING,
            });
            mockAdapter.sendMessage.mockRejectedValue(
                new Error('Graph API rate limit exceeded')
            );
            mockMessageRepository.markOutboundFailed.mockResolvedValue(
                undefined
            );

            await expect(
                service.sendOperatorReply(
                    'conv-1',
                    workspaceId,
                    'operator-user-id',
                    'Hello'
                )
            ).rejects.toThrow(UnprocessableEntityException);

            expect(mockMessageRepository.markOutboundFailed).toHaveBeenCalled();
            expect(
                mockMessageRepository.markOutboundSent
            ).not.toHaveBeenCalled();
        });

        it('says why when the KakaoTalk reply window is closed', async () => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                conversation
            );
            mockMessageRepository.insertPendingOutbound.mockResolvedValue({
                id: 'msg-1',
                status: ENUM_MESSAGE_STATUS.PENDING,
            });
            mockAdapter.sendMessage.mockRejectedValue(
                new UnprocessableEntityException({
                    message: 'kakao.error.replyWindowClosed',
                })
            );

            const err = await service
                .sendOperatorReply(
                    'conv-1',
                    workspaceId,
                    'operator-user-id',
                    'Hi'
                )
                .catch(e => e);

            expect(err).toBeInstanceOf(UnprocessableEntityException);
            expect(err.getResponse().message).toBe(
                'conversation.error.kakaoReplyWindowClosed'
            );
            expect(mockMessageRepository.markOutboundFailed).toHaveBeenCalled();
        });

        it('should throw NotFoundException when the conversation does not exist', async () => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                null
            );

            await expect(
                service.sendOperatorReply(
                    'conv-ghost',
                    workspaceId,
                    'operator-user-id',
                    'Hello'
                )
            ).rejects.toThrow(NotFoundException);

            expect(
                mockMessageRepository.insertPendingOutbound
            ).not.toHaveBeenCalled();
        });

        it('should throw NotFoundException (not the account/adapter path) when the conversation belongs to another workspace', async () => {
            // The repository's own workspace filter is what makes this a 404,
            // not a special-cased comparison here — same as "does not exist".
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                null
            );

            await expect(
                service.sendOperatorReply(
                    'conv-1',
                    'workspace-other',
                    'operator-user-id',
                    'Hello'
                )
            ).rejects.toThrow(NotFoundException);

            expect(
                mockConversationRepository.findOneByIdInWorkspace
            ).toHaveBeenCalledWith('conv-1', 'workspace-other', {
                populate: ['account'],
            });
            expect(mockPlatformRegistry.get).not.toHaveBeenCalled();
            expect(
                mockMessageRepository.insertPendingOutbound
            ).not.toHaveBeenCalled();
        });

        // Operators cannot attach images: attachments were stored but never
        // delivered, so the inbox showed images the customer never got.
        it('stores and sends an operator reply as text only', async () => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                conversation
            );
            mockMessageRepository.insertPendingOutbound.mockResolvedValue({
                id: 'msg-1',
                status: ENUM_MESSAGE_STATUS.PENDING,
            });
            mockAdapter.sendMessage.mockResolvedValue({
                externalId: 'mid.xyz',
            });

            await service.sendOperatorReply(
                'conv-1',
                workspaceId,
                'operator-user-id',
                'See attached'
            );

            expect(
                mockMessageRepository.insertPendingOutbound.mock.calls[0][2]
                    .attachments
            ).toBeUndefined();
            expect(mockAdapter.sendMessage).toHaveBeenCalledWith(
                facebookAccount,
                'user-psid-456',
                {
                    content: { kind: 'text', text: 'See attached' },
                    fallbackText: 'See attached',
                }
            );
        });
    });

    describe('sendOperatorReply with a quoted message', () => {
        const quoted = {
            id: 'msg-q',
            externalId: 'm_quoted',
            text: 'Có ship về Đà Nẵng không shop?',
            direction: ENUM_MESSAGE_DIRECTION.INBOUND,
        };

        beforeEach(() => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                conversation
            );
            mockMessageRepository.insertPendingOutbound.mockResolvedValue({
                id: 'msg-1',
                status: ENUM_MESSAGE_STATUS.PENDING,
            });
            mockAdapter.sendMessage.mockResolvedValue({ externalId: 'mid.r' });
        });

        it('sends the reply quoting the message and stores the quote', async () => {
            mockMessageRepository.findOne.mockResolvedValue(quoted);

            await service.sendOperatorReply(
                'conv-1',
                workspaceId,
                'operator-user-id',
                'Dạ có ạ',
                [],
                'msg-q'
            );

            expect(mockMessageRepository.findOne).toHaveBeenCalledWith({
                id: 'msg-q',
                conversation: 'conv-1',
            });
            expect(mockAdapter.sendMessage).toHaveBeenCalledWith(
                facebookAccount,
                'user-psid-456',
                {
                    content: { kind: 'text', text: 'Dạ có ạ' },
                    fallbackText: 'Dạ có ạ',
                    replyToExternalId: 'm_quoted',
                }
            );
            expect(
                mockMessageRepository.insertPendingOutbound.mock.calls[0][2]
                    .replyTo
            ).toEqual({
                kind: 'message',
                externalId: 'm_quoted',
                messageId: 'msg-q',
                text: 'Có ship về Đà Nẵng không shop?',
                fromCustomer: true,
            });
        });

        it('puts the quote on the first photo only, not on the text after it', async () => {
            mockMessageRepository.findOne.mockResolvedValue(quoted);
            mockS3.checkItem.mockResolvedValue({ size: 1200 });

            await service.sendOperatorReply(
                'conv-1',
                workspaceId,
                'operator-user-id',
                'Dạ có ạ',
                [{ key: 'conversations/conv-1/photo.jpg' }],
                'msg-q'
            );

            const sent = mockAdapter.sendMessage.mock.calls.map(
                ([, , msg]) => msg
            );
            expect(sent).toHaveLength(2);
            expect(sent[0].content.kind).toBe('media');
            expect(sent[0].replyToExternalId).toBe('m_quoted');
            expect(sent[1].content.kind).toBe('text');
            expect(sent[1].replyToExternalId).toBeUndefined();
        });

        it('sends and stores a plain reply on a channel that cannot quote', async () => {
            mockAdapter.capabilities.replyTo = false;
            mockMessageRepository.findOne.mockResolvedValue(quoted);

            await service.sendOperatorReply(
                'conv-1',
                workspaceId,
                'operator-user-id',
                'Dạ có ạ',
                [],
                'msg-q'
            );

            expect(
                mockMessageRepository.insertPendingOutbound.mock.calls[0][2]
                    .replyTo
            ).toBeUndefined();
            expect(
                mockAdapter.sendMessage.mock.calls[0][2].replyToExternalId
            ).toBeUndefined();
        });

        it('refuses a quoted message that is not in this conversation', async () => {
            mockMessageRepository.findOne.mockResolvedValue(null);

            await expect(
                service.sendOperatorReply(
                    'conv-1',
                    workspaceId,
                    'operator-user-id',
                    'Dạ có ạ',
                    [],
                    'msg-other'
                )
            ).rejects.toBeInstanceOf(NotFoundException);
            expect(
                mockMessageRepository.insertPendingOutbound
            ).not.toHaveBeenCalled();
        });
    });

    describe('reactToMessage', () => {
        const message = {
            id: 'msg-1',
            externalId: 'mid.abc123',
            authorType: ENUM_MESSAGE_AUTHOR.USER,
            authorId: 'user-psid-456',
            conversation: { id: 'c' },
        };

        it('reacts via the adapter and persists the reaction', async () => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                conversation
            );
            mockMessageRepository.findOne.mockResolvedValue(message);
            mockAdapter.addReaction.mockResolvedValue(undefined);
            mockMessageRepository.applyReaction.mockResolvedValue({
                ...message,
                reactions: [{ emoji: '❤', actorType: 'operator' }],
            });
            mockUserRepository.find.mockResolvedValue([]);

            await service.reactToMessage({
                conversationId: 'conv-1',
                workspaceId,
                messageId: 'msg-1',
                emoji: '❤',
                action: 'react',
                operatorUserId: 'operator-user-id',
            });

            expect(
                mockConversationRepository.findOneByIdInWorkspace
            ).toHaveBeenCalledWith('conv-1', workspaceId, {
                populate: ['account'],
            });
            expect(mockAdapter.addReaction).toHaveBeenCalledWith(
                facebookAccount,
                'user-psid-456',
                'mid.abc123',
                '❤',
                'react'
            );
            expect(mockMessageRepository.applyReaction).toHaveBeenCalledWith(
                'conv-1',
                'mid.abc123',
                {
                    emoji: '❤',
                    actorType: 'operator',
                    actorId: 'operator-user-id',
                    action: 'react',
                }
            );
        });

        it('throws when the adapter does not support outbound reactions', async () => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                conversation
            );
            mockMessageRepository.findOne.mockResolvedValue(message);
            mockAdapter.capabilities.reactions.outbound = false;

            await expect(
                service.reactToMessage({
                    conversationId: 'conv-1',
                    workspaceId,
                    messageId: 'msg-1',
                    emoji: '❤',
                    action: 'react',
                    operatorUserId: 'operator-user-id',
                })
            ).rejects.toThrow(UnprocessableEntityException);

            expect(mockAdapter.addReaction).not.toHaveBeenCalled();
            expect(mockMessageRepository.applyReaction).not.toHaveBeenCalled();
        });

        it("refuses an unreact on a channel that can't take one back (Zalo)", async () => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                conversation
            );
            mockMessageRepository.findOne.mockResolvedValue(message);
            mockAdapter.capabilities.reactions.unreact = false;

            await expect(
                service.reactToMessage({
                    conversationId: 'conv-1',
                    workspaceId,
                    messageId: 'msg-1',
                    emoji: '❤',
                    action: 'unreact',
                    operatorUserId: 'operator-user-id',
                })
            ).rejects.toThrow(UnprocessableEntityException);

            expect(mockAdapter.addReaction).not.toHaveBeenCalled();
            expect(mockMessageRepository.applyReaction).not.toHaveBeenCalled();
        });

        it('throws NotFoundException when the conversation does not exist', async () => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                null
            );

            await expect(
                service.reactToMessage({
                    conversationId: 'conv-ghost',
                    workspaceId,
                    messageId: 'msg-1',
                    emoji: '❤',
                    action: 'react',
                    operatorUserId: 'operator-user-id',
                })
            ).rejects.toThrow(NotFoundException);
        });

        it('throws NotFoundException when the conversation belongs to another workspace', async () => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                null
            );

            await expect(
                service.reactToMessage({
                    conversationId: 'conv-1',
                    workspaceId: 'workspace-other',
                    messageId: 'msg-1',
                    emoji: '❤',
                    action: 'react',
                    operatorUserId: 'operator-user-id',
                })
            ).rejects.toThrow(NotFoundException);

            expect(
                mockConversationRepository.findOneByIdInWorkspace
            ).toHaveBeenCalledWith('conv-1', 'workspace-other', {
                populate: ['account'],
            });
            expect(mockAdapter.addReaction).not.toHaveBeenCalled();
        });

        it('throws NotFoundException when the message does not exist', async () => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                conversation
            );
            mockMessageRepository.findOne.mockResolvedValue(null);

            await expect(
                service.reactToMessage({
                    conversationId: 'conv-1',
                    workspaceId,
                    messageId: 'msg-ghost',
                    emoji: '❤',
                    action: 'react',
                    operatorUserId: 'operator-user-id',
                })
            ).rejects.toThrow(NotFoundException);
        });
    });

    describe('listMessages', () => {
        it('should return the message history for an existing conversation', async () => {
            const messages = [
                {
                    id: 'msg-1',
                    authorType: ENUM_MESSAGE_AUTHOR.USER,
                    text: 'Hi',
                },
                {
                    id: 'msg-2',
                    authorType: ENUM_MESSAGE_AUTHOR.BOT,
                    text: 'Hello!',
                },
                {
                    id: 'msg-3',
                    authorType: ENUM_MESSAGE_AUTHOR.OPERATOR,
                    text: 'Helping you now.',
                },
            ];

            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                {
                    id: 'conv-1',
                }
            );
            mockMessageRepository.findByConversation.mockResolvedValue(
                messages
            );
            mockMessageRepository.countByConversation.mockResolvedValue(137);

            const result = await service.listMessages('conv-1', workspaceId, {
                limit: 50,
                offset: 0,
            });

            expect(
                mockConversationRepository.findOneByIdInWorkspace
            ).toHaveBeenCalledWith('conv-1', workspaceId, {
                populate: ['chatbot', 'account'],
            });
            expect(
                mockMessageRepository.findByConversation
            ).toHaveBeenCalledWith('conv-1', {
                limit: 50,
                offset: 0,
            });
            expect(result.messages).toHaveLength(3);
            expect(result.conversation).toEqual({ id: 'conv-1' });
            // real conversation total, independent of the returned page size
            expect(result.total).toBe(137);
        });

        it('should throw NotFoundException when the conversation does not exist', async () => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                null
            );

            await expect(
                service.listMessages('conv-ghost', workspaceId)
            ).rejects.toThrow(NotFoundException);

            expect(
                mockMessageRepository.findByConversation
            ).not.toHaveBeenCalled();
        });

        it('should throw NotFoundException when the conversation belongs to another workspace', async () => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                null
            );

            await expect(
                service.listMessages('conv-1', 'workspace-other')
            ).rejects.toThrow(NotFoundException);

            expect(
                mockConversationRepository.findOneByIdInWorkspace
            ).toHaveBeenCalledWith('conv-1', 'workspace-other', {
                populate: ['chatbot', 'account'],
            });
            expect(
                mockMessageRepository.findByConversation
            ).not.toHaveBeenCalled();
        });

        it('should return an empty array when the conversation has no messages yet', async () => {
            mockConversationRepository.findOneByIdInWorkspace.mockResolvedValue(
                {
                    id: 'conv-1',
                }
            );
            mockMessageRepository.findByConversation.mockResolvedValue([]);

            const result = await service.listMessages('conv-1', workspaceId);

            expect(result.messages).toHaveLength(0);
        });
    });

    describe('buildUserNameMap', () => {
        // users.id is a uuid column. Imported page messages are OPERATOR with
        // a numeric platform id, and passing that to the query made Postgres
        // reject the whole statement — taking the entire message list with it.
        it('never sends a non-uuid author id to the users query', async () => {
            const service = buildService();
            mockUserRepository.find.mockResolvedValue([]);

            await service.buildUserNameMap([
                {
                    authorId: '111848957952146',
                    authorType: ENUM_MESSAGE_AUTHOR.OPERATOR,
                } as MessageEntity,
                {
                    authorId: '3f7c1b2e-8a4d-4c19-9f2b-1d6e5a0c7b34',
                    authorType: ENUM_MESSAGE_AUTHOR.OPERATOR,
                } as MessageEntity,
            ]);

            expect(mockUserRepository.find).toHaveBeenCalledWith({
                id: { $in: ['3f7c1b2e-8a4d-4c19-9f2b-1d6e5a0c7b34'] },
            });
        });

        it('skips the query entirely when no operator id is a uuid', async () => {
            const service = buildService();
            mockUserRepository.find.mockResolvedValue([]);

            const map = await service.buildUserNameMap([
                {
                    authorId: '111848957952146',
                    authorType: ENUM_MESSAGE_AUTHOR.OPERATOR,
                } as MessageEntity,
            ]);

            expect(mockUserRepository.find).not.toHaveBeenCalled();
            expect(map.size).toBe(0);
        });
    });

    describe('resolveAuthor (via mapMessage)', () => {
        const buildMessage = (overrides: Partial<MessageEntity> = {}) =>
            ({
                authorId: 'a-1',
                authorType: ENUM_MESSAGE_AUTHOR.OPERATOR,
                conversation: { id: 'c' },
                ...overrides,
            }) as MessageEntity;

        it('uses operator full name from the user-name map', async () => {
            const service = buildService();
            const msg = buildMessage({
                authorId: 'op-1',
                authorType: ENUM_MESSAGE_AUTHOR.OPERATOR,
            });
            const dto = await service.mapMessage(
                msg,
                undefined,
                new Map([['op-1', 'Ada Lovelace']])
            );
            expect(dto.author).toEqual({ id: 'op-1', name: 'Ada Lovelace' });
        });

        // Imported page messages (adapter.reconcile / message_echoes) are
        // OPERATOR but carry the platform's page id, not an eccho user uuid.
        it('names an imported page message after the account, not the raw page id', async () => {
            const service = buildService();
            const msg = buildMessage({
                authorId: '111848957952146',
                authorType: ENUM_MESSAGE_AUTHOR.OPERATOR,
            });
            const conversation = {
                account: { name: 'PeaceMaker and Insensitive' },
            } as any;

            const dto = await service.mapMessage(msg, conversation, new Map());

            expect(dto.author).toEqual({
                id: '111848957952146',
                name: 'PeaceMaker and Insensitive',
            });
        });

        it('falls back to author id when operator is missing from the map', async () => {
            const service = buildService();
            const msg = buildMessage({ authorId: 'op-2' });
            const dto = await service.mapMessage(msg, undefined, new Map());
            expect(dto.author).toEqual({ id: 'op-2', name: 'op-2' });
        });

        it('names a SYSTEM note after the platform, not the customer', async () => {
            const service = buildService();
            const msg = buildMessage({
                authorId: 'SYSTEM',
                authorType: ENUM_MESSAGE_AUTHOR.SYSTEM,
            });
            const conversation = { senderName: 'Lan' } as ConversationEntity;
            const dto = await service.mapMessage(msg, conversation);
            expect(dto.author).toEqual({ id: 'SYSTEM', name: 'SYSTEM' });
        });

        it('uses chatbot name for BOT messages when conversation.chatbot is populated', async () => {
            const service = buildService();
            const msg = buildMessage({
                authorId: 'bot-1',
                authorType: ENUM_MESSAGE_AUTHOR.BOT,
            });
            const conversation = {
                chatbot: { name: 'Ecbot Assistant' },
            } as ConversationEntity;
            const dto = await service.mapMessage(msg, conversation);
            expect(dto.author).toEqual({
                id: 'bot-1',
                name: 'Ecbot Assistant',
            });
        });

        it('falls back to author id for BOT when chatbot is not populated', async () => {
            const service = buildService();
            const msg = buildMessage({
                authorId: 'bot-1',
                authorType: ENUM_MESSAGE_AUTHOR.BOT,
            });
            const dto = await service.mapMessage(msg, undefined);
            expect(dto.author).toEqual({ id: 'bot-1', name: 'bot-1' });
        });

        it('uses conversation.senderName for USER messages', async () => {
            const service = buildService();
            const msg = buildMessage({
                authorId: 'u-1',
                authorType: ENUM_MESSAGE_AUTHOR.USER,
            });
            const conversation = {
                senderName: 'Jane Doe',
            } as ConversationEntity;
            const dto = await service.mapMessage(msg, conversation);
            expect(dto.author).toEqual({ id: 'u-1', name: 'Jane Doe' });
        });

        it('falls back to author id for USER when senderName is absent', async () => {
            const service = buildService();
            const msg = buildMessage({
                authorId: 'u-1',
                authorType: ENUM_MESSAGE_AUTHOR.USER,
            });
            const dto = await service.mapMessage(msg, {} as ConversationEntity);
            expect(dto.author).toEqual({ id: 'u-1', name: 'u-1' });
        });
    });

    describe('tool calls (via mapMessages)', () => {
        it('tells the inbox what kind of tool each saved call used', async () => {
            const sent = new Date('2026-10-01T10:00:05Z');
            const bot = {
                authorId: 'bot-1',
                authorType: ENUM_MESSAGE_AUTHOR.BOT,
                conversation: { id: 'c' },
                dateSent: sent,
            } as unknown as MessageEntity;
            const invocation = (over: Record<string, unknown>) =>
                ({
                    id: 'inv',
                    actionName: undefined,
                    inputArgs: {},
                    status: ENUM_TOOL_INVOCATION_STATUS.SUCCESS,
                    outputResult: {},
                    durationMs: 12,
                    createdAt: new Date('2026-10-01T10:00:01Z'),
                    ...over,
                }) as unknown as ToolInvocationEntity;

            const [dto] = await buildService().mapMessages(
                [bot],
                undefined,
                undefined,
                [
                    invocation({
                        id: 'a',
                        actionName: 'get_order',
                        tool: {
                            displayName: 'Shopify',
                            kind: ENUM_TOOL_KIND.MCP,
                            mcpProvider: ENUM_MCP_PROVIDER.COMPOSIO,
                        },
                    }),
                    invocation({
                        id: 'b',
                        tool: {
                            displayName: 'Product search',
                            kind: ENUM_TOOL_KIND.HTTP,
                        },
                    }),
                ]
            );

            expect(dto.toolCalls).toEqual([
                expect.objectContaining({
                    invocationId: 'a',
                    toolName: 'Shopify',
                    actionName: 'get_order',
                    kind: 'mcp',
                }),
                expect.objectContaining({
                    invocationId: 'b',
                    toolName: 'Product search',
                    kind: 'http',
                }),
            ]);
        });
    });

    describe('agent activity (via mapMessages)', () => {
        const bot = (sent: string) =>
            ({
                authorId: 'bot-1',
                authorType: ENUM_MESSAGE_AUTHOR.BOT,
                conversation: { id: 'c' },
                dateSent: new Date(sent),
            }) as unknown as MessageEntity;
        const activity = (over: Record<string, unknown>) =>
            ({
                id: 'act',
                conversationId: 'c',
                createdAt: new Date('2026-10-01T10:00:01Z'),
                ...over,
            }) as unknown as ConversationActivityEntity;

        it('notes a silent turn under the customer message it left unanswered', async () => {
            const customer = (sent: string) =>
                ({
                    authorId: 'cust',
                    authorType: ENUM_MESSAGE_AUTHOR.USER,
                    direction: 'INBOUND',
                    conversation: { id: 'c' },
                    dateSent: new Date(sent),
                }) as unknown as MessageEntity;
            const [asked, , thanked] = await buildService().mapMessages(
                [
                    customer('2026-10-01T09:59:00Z'),
                    bot('2026-10-01T09:59:30Z'),
                    customer('2026-10-01T10:00:00Z'),
                ],
                undefined,
                undefined,
                [],
                [
                    activity({
                        kind: ENUM_CONVERSATION_ACTIVITY_KIND.NO_REPLY,
                        label: 'customer said ok',
                    }),
                ]
            );

            expect(thanked.noReply).toEqual({ reason: 'customer said ok' });
            expect(asked.noReply).toBeUndefined();
        });

        it('shows a loaded skill as a skill step under the next bot reply', async () => {
            const [dto] = await buildService().mapMessages(
                [bot('2026-10-01T10:00:05Z')],
                undefined,
                undefined,
                [],
                [
                    activity({
                        id: 'a',
                        kind: ENUM_CONVERSATION_ACTIVITY_KIND.SKILL,
                        label: 'refunds',
                    }),
                ]
            );

            // No duration: a skill load is not timed, so no "0ms".
            expect(dto.toolCalls).toEqual([
                {
                    invocationId: 'a',
                    toolName: 'load_skill',
                    args: { slug: 'refunds' },
                    status: 'success',
                    kind: 'skill',
                },
            ]);
        });

        it('shows a knowledge search with its count and source links', async () => {
            const [first, second] = await buildService().mapMessages(
                [bot('2026-10-01T10:00:05Z'), bot('2026-10-01T10:05:00Z')],
                undefined,
                undefined,
                [],
                [
                    activity({
                        kind: ENUM_CONVERSATION_ACTIVITY_KIND.KNOWLEDGE,
                        payload: {
                            count: 2,
                            sources: [
                                {
                                    id: 'KB-1',
                                    title: 'Refund policy',
                                    sourceUrl: 'https://shop.vn/refunds',
                                },
                            ],
                        },
                    }),
                ]
            );

            expect(first.knowledgeCount).toBe(2);
            expect(first.sources).toEqual([
                {
                    id: 'KB-1',
                    title: 'Refund policy',
                    sourceUrl: 'https://shop.vn/refunds',
                },
            ]);
            expect(second.knowledgeCount).toBeUndefined();
        });

        it('shows a built-in tool call as its step, failed ones as errors', async () => {
            const [dto] = await buildService().mapMessages(
                [bot('2026-10-01T10:00:05Z')],
                undefined,
                undefined,
                [],
                [
                    activity({
                        id: 'a',
                        kind: ENUM_CONVERSATION_ACTIVITY_KIND.TOOL,
                        label: 'apply_customer_tag',
                        payload: {
                            tool: {
                                kind: 'handoff',
                                args: { name: 'Đã cọc' },
                                result: { ok: true, triggeredHandoff: true },
                            },
                        },
                    }),
                    activity({
                        id: 'b',
                        kind: ENUM_CONVERSATION_ACTIVITY_KIND.TOOL,
                        label: 'set_customer_field',
                        payload: {
                            tool: {
                                kind: 'customer',
                                args: { key: 'phone' },
                                error: 'invalid phone',
                            },
                        },
                    }),
                ]
            );

            expect(dto.toolCalls).toEqual([
                {
                    invocationId: 'a',
                    toolName: 'apply_customer_tag',
                    args: { name: 'Đã cọc' },
                    status: 'success',
                    result: { ok: true, triggeredHandoff: true },
                    kind: 'handoff',
                },
                {
                    invocationId: 'b',
                    toolName: 'set_customer_field',
                    args: { key: 'phone' },
                    status: 'error',
                    error: 'invalid phone',
                    kind: 'customer',
                },
            ]);
        });

        it('orders skill steps and tool calls by when they happened', async () => {
            const [dto] = await buildService().mapMessages(
                [bot('2026-10-01T10:00:09Z')],
                undefined,
                undefined,
                [
                    {
                        id: 'tool',
                        inputArgs: {},
                        status: ENUM_TOOL_INVOCATION_STATUS.SUCCESS,
                        durationMs: 5,
                        createdAt: new Date('2026-10-01T10:00:03Z'),
                        tool: {
                            displayName: 'Shopify',
                            kind: ENUM_TOOL_KIND.MCP,
                        },
                    } as unknown as ToolInvocationEntity,
                ],
                [
                    activity({
                        id: 'skill',
                        kind: ENUM_CONVERSATION_ACTIVITY_KIND.SKILL,
                        label: 'refunds',
                        createdAt: new Date('2026-10-01T10:00:01Z'),
                    }),
                ]
            );

            expect(dto.toolCalls?.map(c => c.invocationId)).toEqual([
                'skill',
                'tool',
            ]);
        });
    });

    describe('attachments (via mapMessage)', () => {
        it('exposes image attachments as { type, url } for the inbox', async () => {
            const dto = await buildService().mapMessage({
                authorId: 'bot-1',
                authorType: ENUM_MESSAGE_AUTHOR.BOT,
                conversation: { id: 'c' },
                attachments: [
                    // Already parsed by MessageAttachmentsType when read.
                    { type: 'image', url: 'https://cdn/s.jpg' },
                    { type: 'image', key: 'conversations/c/a.jpg' },
                ],
            } as unknown as MessageEntity);

            expect(dto.attachments).toEqual([
                { type: 'image', url: 'https://cdn/s.jpg' },
                {
                    type: 'image',
                    url: 'https://s3/conversations/c/a.jpg?sig',
                },
            ]);
        });

        it('defaults to an empty list', async () => {
            const dto = await buildService().mapMessage({
                authorId: 'bot-1',
                authorType: ENUM_MESSAGE_AUTHOR.BOT,
                conversation: { id: 'c' },
            } as unknown as MessageEntity);

            expect(dto.attachments).toEqual([]);
        });
    });
});
