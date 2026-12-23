import {
    BadRequestException,
    ForbiddenException,
    NotFoundException,
} from '@nestjs/common';
import { ConversationWorkspaceController } from '../../../src/modules/conversation/controllers/conversation.workspace.controller';
import { ENUM_CONVERSATION_STATUS } from '../../../src/modules/conversation/enums/conversation.enum';
import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { WorkspaceEntity } from '../../../src/modules/workspace/repository/entities/workspace.entity';
import { ConversationGetResponseDto } from '../../../src/modules/conversation/dtos/response/conversation.get.response.dto';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from '../../../src/modules/policy/enums/policy.enum';

const mockConversationService = {
    findByWorkspace: jest.fn(),
    countByWorkspace: jest.fn(),
    findOneById: jest.fn(),
    findOneByIdInWorkspace: jest.fn(),
    updateStatus: jest.fn(),
    setBotEnabled: jest.fn(),
    setTimezone: jest.fn(),
    notifyOperators: jest.fn(),
    mapGet: jest.fn(),
    mapList: jest.fn(),
    getUnreadCounts: jest.fn(),
    markConversationRead: jest.fn(),
    countWaiting: jest.fn(),
};

const mockPaginationService = {
    totalPage: jest.fn(),
};

const mockConversationMessagingService = {
    listMessages: jest.fn(),
    mapMessages: jest.fn(),
    sendOperatorReply: jest.fn(),
    reactToMessage: jest.fn(),
    mapMessage: jest.fn(),
    buildUserNameMap: jest.fn(),
    listToolInvocations: jest.fn(),
    listActivities: jest.fn().mockResolvedValue([]),
};

const mockActivityService = {
    createByUserWithWorkspace: jest.fn(),
};

const mockMarketingService = {
    customerListFilter: jest.fn(),
};

const mockTagAssignmentService = {
    customerListFilter: jest.fn(),
};

const mockAbilityService = {
    can: jest.fn(),
};

const mockOrderService = {
    pendingCustomerFilter: jest.fn(),
};

const mockKnowledgeGapService = {
    openConversationFilter: jest.fn(),
};

function buildController(): ConversationWorkspaceController {
    return new ConversationWorkspaceController(
        mockConversationService as any,
        mockPaginationService as any,
        mockConversationMessagingService as any,
        mockActivityService as any,
        mockMarketingService as any,
        mockTagAssignmentService as any,
        mockAbilityService as any,
        mockOrderService as any,
        mockKnowledgeGapService as any
    );
}

const workspaceId = 'workspace-id-1';
const workspace = { id: workspaceId } as WorkspaceEntity;
const operatorId = 'operator-id-1';
const user = { id: operatorId, email: 'op@acme.test' } as any;

const basePagination = {
    _search: {},
    _limit: 20,
    _offset: 0,
    _order: {},
    _availableOrderBy: [],
    _availableOrderDirection: [],
};

const mockConversation = {
    id: 'conv-1',
    senderId: 'sender-1',
    status: ENUM_CONVERSATION_STATUS.OPEN,
    botEnabled: true,
    fallbackCount: 0,
    handoffAt: null,
    resolvedAt: null,
    lastMessageAt: new Date(),
    handoffReason: null,
    chatbot: { id: 'chatbot-1' },
    account: {
        id: 'account-1',
        type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
        name: 'Test Page',
        slug: 'test-page',
        link: 'https://fb.com/test-page',
        status: 'ACTIVE',
        workspace: workspaceId,
    },
    createdAt: new Date(),
    updatedAt: new Date(),
};

const mockMappedConversation: ConversationGetResponseDto = {
    id: 'conv-1',
    senderId: 'sender-1',
    status: ENUM_CONVERSATION_STATUS.OPEN,
    botEnabled: true,
    fallbackCount: 0,
    createdAt: new Date(),
    canReact: false,
    canUnreact: false,
    canReplyTo: false,
};

describe('ConversationWorkspaceController', () => {
    let controller: ConversationWorkspaceController;

    beforeEach(() => {
        jest.clearAllMocks();
        controller = buildController();
        mockConversationService.mapList.mockReturnValue([
            mockMappedConversation,
        ]);
        mockConversationService.mapGet.mockReturnValue(mockMappedConversation);
        mockPaginationService.totalPage.mockReturnValue(1);
        mockConversationService.getUnreadCounts.mockResolvedValue(new Map());
        mockAbilityService.can.mockResolvedValue(true);
    });

    describe('list', () => {
        it('should return paginated conversations with default (empty) filters', async () => {
            mockConversationService.findByWorkspace.mockResolvedValue([
                mockConversation,
            ]);
            mockConversationService.countByWorkspace.mockResolvedValue(1);

            const result = await controller.list(
                workspace,
                operatorId,
                basePagination as any,
                {},
                {},
                {},
                {},
                {},
                {}
            );

            expect(
                mockConversationService.findByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                {},
                {
                    paging: { limit: 20, offset: 0 },
                    order: {},
                }
            );
            expect(
                mockConversationService.countByWorkspace
            ).toHaveBeenCalledWith(workspaceId, {});
            expect(mockPaginationService.totalPage).toHaveBeenCalledWith(1, 20);
            expect(result).toEqual({
                _pagination: { total: 1, totalPage: 1 },
                data: [mockMappedConversation],
            });
        });

        it('should pass status filter to service when provided', async () => {
            // The pipe transforms '?status=RESOLVED' into this object
            const statusFilter = {
                status: { $in: [ENUM_CONVERSATION_STATUS.RESOLVED] },
            };

            mockConversationService.findByWorkspace.mockResolvedValue([]);
            mockConversationService.countByWorkspace.mockResolvedValue(0);

            await controller.list(
                workspace,
                operatorId,
                basePagination as any,
                statusFilter,
                {},
                {},
                {},
                {},
                {}
            );

            expect(
                mockConversationService.findByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                expect.objectContaining(statusFilter),
                expect.anything()
            );
            expect(
                mockConversationService.countByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                expect.objectContaining(statusFilter)
            );
        });

        it('should pass customer filter to service when provided', async () => {
            // The pipe transforms '?customer=<id>' into this object
            const customerFilter = {
                'contactPoint.customer.id': { $eq: 'customer-1' },
            };

            mockConversationService.findByWorkspace.mockResolvedValue([]);
            mockConversationService.countByWorkspace.mockResolvedValue(0);

            await controller.list(
                workspace,
                operatorId,
                basePagination as any,
                {},
                {},
                {},
                {},
                {},
                customerFilter
            );

            expect(
                mockConversationService.findByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                expect.objectContaining(customerFilter),
                expect.anything()
            );
            expect(
                mockConversationService.countByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                expect.objectContaining(customerFilter)
            );
        });

        it('should filter to conversations still waiting for staff when needsStaff is set', async () => {
            // The not-null pipe turns '?needsStaff=true' into this filter
            const waiting = { handoffAt: { $ne: null } };

            mockConversationService.findByWorkspace.mockResolvedValue([]);
            mockConversationService.countByWorkspace.mockResolvedValue(0);

            await controller.list(
                workspace,
                operatorId,
                basePagination,
                {},
                {},
                {},
                {},
                {},
                {},
                undefined,
                undefined,
                undefined,
                waiting
            );

            expect(
                mockConversationService.findByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                expect.objectContaining(waiting),
                expect.anything()
            );
            // The count must narrow too, or the page shows a total it cannot list.
            expect(
                mockConversationService.countByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                expect.objectContaining(waiting)
            );
        });

        it('should pass account type filter to service when provided', async () => {
            // The pipe transforms '?accountType=FACEBOOK_PAGE' into this object
            const accountTypeFilter = {
                'account.type': {
                    $in: [ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE],
                },
            };

            mockConversationService.findByWorkspace.mockResolvedValue([]);
            mockConversationService.countByWorkspace.mockResolvedValue(0);

            await controller.list(
                workspace,
                operatorId,
                basePagination as any,
                {},
                accountTypeFilter,
                {},
                {},
                {},
                {}
            );

            expect(
                mockConversationService.findByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                expect.objectContaining(accountTypeFilter),
                expect.anything()
            );
            expect(
                mockConversationService.countByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                expect.objectContaining(accountTypeFilter)
            );
        });

        it('should pass account id filter to service when provided', async () => {
            // The pipe transforms '?account=account-1' into this object
            const accountFilter = {
                'account.id': { $eq: 'account-1' },
            };

            mockConversationService.findByWorkspace.mockResolvedValue([]);
            mockConversationService.countByWorkspace.mockResolvedValue(0);

            await controller.list(
                workspace,
                operatorId,
                basePagination as any,
                {},
                {},
                accountFilter,
                {},
                {},
                {}
            );

            expect(
                mockConversationService.findByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                expect.objectContaining(accountFilter),
                expect.anything()
            );
            expect(
                mockConversationService.countByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                expect.objectContaining(accountFilter)
            );
        });

        it('should merge all filters together into a single find object', async () => {
            const statusFilter = {
                status: { $in: [ENUM_CONVERSATION_STATUS.RESOLVED] },
            };
            const accountTypeFilter = {
                'account.type': { $in: [ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE] },
            };
            const accountFilter = {
                'account.id': { $eq: 'account-1' },
            };

            mockConversationService.findByWorkspace.mockResolvedValue([]);
            mockConversationService.countByWorkspace.mockResolvedValue(0);

            await controller.list(
                workspace,
                operatorId,
                basePagination as any,
                statusFilter,
                accountTypeFilter,
                accountFilter,
                {},
                {},
                {}
            );

            const expectedFind = {
                ...statusFilter,
                ...accountTypeFilter,
                ...accountFilter,
            };

            expect(
                mockConversationService.findByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                expect.objectContaining(expectedFind),
                expect.anything()
            );
            expect(
                mockConversationService.countByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                expect.objectContaining(expectedFind)
            );
        });

        it('filters by the customer journey stage and tags, through the contact point', async () => {
            const stageFragment = { id: { $in: 'stage-subquery' } };
            const tagFragment = { id: { $in: 'tag-subquery' } };
            mockMarketingService.customerListFilter.mockReturnValue({
                $and: [stageFragment],
            });
            mockTagAssignmentService.customerListFilter.mockReturnValue(
                tagFragment
            );
            mockConversationService.findByWorkspace.mockResolvedValue([]);
            mockConversationService.countByWorkspace.mockResolvedValue(0);
            const tagA = '0b7c4f8e-3f7a-4c55-9d1e-1f2a3b4c5d6e';
            const tagB = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

            await controller.list(
                workspace,
                operatorId,
                basePagination as any,
                {},
                {},
                {},
                {},
                {},
                {},
                { stage: { $in: ['ASKED_PRICE', 'NEW'] } },
                { tag: `${tagA},${tagB}` },
                ENUM_POLICY_ROLE_TYPE.USER
            );

            expect(mockAbilityService.can).toHaveBeenCalledWith(
                workspace,
                { id: operatorId, type: ENUM_POLICY_ROLE_TYPE.USER },
                {
                    subject: ENUM_POLICY_SUBJECT.CUSTOMER,
                    action: [ENUM_POLICY_ACTION.READ],
                }
            );

            expect(
                mockMarketingService.customerListFilter
            ).toHaveBeenCalledWith({ stages: ['ASKED_PRICE', 'NEW'] });
            expect(
                mockTagAssignmentService.customerListFilter
            ).toHaveBeenCalledWith([tagA, tagB]);
            const expected = {
                $and: [
                    {
                        contactPoint: {
                            customer: {
                                $and: [{ $and: [stageFragment] }, tagFragment],
                            },
                        },
                    },
                ],
            };
            expect(
                mockConversationService.findByWorkspace
            ).toHaveBeenCalledWith(workspaceId, expected, expect.anything());
            expect(
                mockConversationService.countByWorkspace
            ).toHaveBeenCalledWith(workspaceId, expected);
        });

        it('does not filter by customer when neither stage nor tag is given', async () => {
            mockConversationService.findByWorkspace.mockResolvedValue([]);
            mockConversationService.countByWorkspace.mockResolvedValue(0);

            await controller.list(
                workspace,
                operatorId,
                basePagination as any,
                {},
                {},
                {},
                {},
                {},
                {},
                undefined,
                undefined
            );

            expect(mockAbilityService.can).not.toHaveBeenCalled();
            expect(
                mockMarketingService.customerListFilter
            ).not.toHaveBeenCalled();
            expect(
                mockTagAssignmentService.customerListFilter
            ).not.toHaveBeenCalled();
            expect(
                mockConversationService.findByWorkspace
            ).toHaveBeenCalledWith(workspaceId, {}, expect.anything());
        });

        it('refuses the tag and stage filters without reading customers', async () => {
            mockAbilityService.can.mockResolvedValue(false);

            for (const [stage, tag] of [
                [{ stage: { $in: ['ASKED_PRICE'] } }, undefined],
                [undefined, { tag: '0b7c4f8e-3f7a-4c55-9d1e-1f2a3b4c5d6e' }],
            ]) {
                await expect(
                    controller.list(
                        workspace,
                        operatorId,
                        basePagination as any,
                        {},
                        {},
                        {},
                        {},
                        {},
                        {},
                        stage,
                        tag,
                        ENUM_POLICY_ROLE_TYPE.USER
                    )
                ).rejects.toBeInstanceOf(ForbiddenException);
            }
            expect(
                mockConversationService.findByWorkspace
            ).not.toHaveBeenCalled();
        });

        it('narrows to Đơn chờ chốt and Thiếu kiến thức through the order and question sub-queries', async () => {
            const pendingCustomers = { id: { $in: 'pending-order-subquery' } };
            const askedIn = { id: { $in: 'open-gap-subquery' } };
            mockOrderService.pendingCustomerFilter.mockReturnValue(
                pendingCustomers
            );
            mockKnowledgeGapService.openConversationFilter.mockReturnValue(
                askedIn
            );
            mockConversationService.findByWorkspace.mockResolvedValue([]);
            mockConversationService.countByWorkspace.mockResolvedValue(0);

            await controller.list(
                workspace,
                operatorId,
                basePagination as any,
                {},
                {},
                {},
                {},
                {},
                {},
                undefined,
                undefined,
                ENUM_POLICY_ROLE_TYPE.USER,
                undefined,
                { pendingOrder: { $ne: null } },
                { openGap: { $ne: null } }
            );

            expect(mockOrderService.pendingCustomerFilter).toHaveBeenCalledWith(
                workspaceId
            );
            expect(
                mockKnowledgeGapService.openConversationFilter
            ).toHaveBeenCalledWith(workspaceId);
            const expected = {
                $and: [
                    { contactPoint: { customer: pendingCustomers } },
                    askedIn,
                ],
            };
            expect(
                mockConversationService.findByWorkspace
            ).toHaveBeenCalledWith(workspaceId, expected, expect.anything());
            expect(
                mockConversationService.countByWorkspace
            ).toHaveBeenCalledWith(workspaceId, expected);
        });

        it('refuses Đơn chờ chốt without reading orders, and Thiếu kiến thức without reading knowledge', async () => {
            mockAbilityService.can.mockResolvedValue(false);

            for (const [pendingOrder, openGap, subject] of [
                [
                    { pendingOrder: { $ne: null } },
                    undefined,
                    ENUM_POLICY_SUBJECT.ORDER,
                ],
                [
                    undefined,
                    { openGap: { $ne: null } },
                    ENUM_POLICY_SUBJECT.KNOWLEDGE_BASE,
                ],
            ] as const) {
                mockAbilityService.can.mockClear();
                await expect(
                    controller.list(
                        workspace,
                        operatorId,
                        basePagination as any,
                        {},
                        {},
                        {},
                        {},
                        {},
                        {},
                        undefined,
                        undefined,
                        ENUM_POLICY_ROLE_TYPE.USER,
                        undefined,
                        pendingOrder,
                        openGap
                    )
                ).rejects.toBeInstanceOf(ForbiddenException);
                expect(mockAbilityService.can).toHaveBeenCalledWith(
                    workspace,
                    { id: operatorId, type: ENUM_POLICY_ROLE_TYPE.USER },
                    { subject, action: [ENUM_POLICY_ACTION.READ] }
                );
            }
            expect(
                mockConversationService.findByWorkspace
            ).not.toHaveBeenCalled();
        });

        it('rejects a tag that is not an id', async () => {
            await expect(
                controller.list(
                    workspace,
                    operatorId,
                    basePagination as any,
                    {},
                    {},
                    {},
                    {},
                    {},
                    {},
                    undefined,
                    { tag: 'vip' }
                )
            ).rejects.toBeInstanceOf(BadRequestException);
            expect(
                mockConversationService.findByWorkspace
            ).not.toHaveBeenCalled();
        });

        it('should merge search filter into the find object', async () => {
            const paginationWithSearch = {
                ...basePagination,
                _search: { senderId: { $ilike: '%sender%' } },
            };

            mockConversationService.findByWorkspace.mockResolvedValue([]);
            mockConversationService.countByWorkspace.mockResolvedValue(0);

            await controller.list(
                workspace,
                operatorId,
                paginationWithSearch as any,
                {},
                {},
                {},
                {},
                {},
                {}
            );

            expect(
                mockConversationService.findByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                expect.objectContaining(paginationWithSearch._search),
                expect.anything()
            );
        });

        it('should forward _limit and _offset to service as paging options', async () => {
            const paginationWithOffset = {
                ...basePagination,
                _limit: 10,
                _offset: 20,
            };

            mockConversationService.findByWorkspace.mockResolvedValue([]);
            mockConversationService.countByWorkspace.mockResolvedValue(0);

            await controller.list(
                workspace,
                operatorId,
                paginationWithOffset as any,
                {},
                {},
                {},
                {},
                {},
                {}
            );

            expect(
                mockConversationService.findByWorkspace
            ).toHaveBeenCalledWith(
                workspaceId,
                {},
                {
                    paging: { limit: 10, offset: 20 },
                    order: {},
                }
            );
            expect(mockPaginationService.totalPage).toHaveBeenCalledWith(0, 10);
        });

        it('should return correct pagination metadata', async () => {
            mockConversationService.findByWorkspace.mockResolvedValue([
                mockConversation,
                mockConversation,
            ]);
            mockConversationService.countByWorkspace.mockResolvedValue(50);
            mockPaginationService.totalPage.mockReturnValue(3);

            const result = await controller.list(
                workspace,
                operatorId,
                { ...basePagination, _limit: 20 } as any,
                {},
                {},
                {},
                {},
                {},
                {}
            );

            expect(result._pagination).toEqual({ total: 50, totalPage: 3 });
        });

        it('should call mapList with conversations and unread counts from service', async () => {
            const conversations = [
                mockConversation,
                { ...mockConversation, id: 'conv-2' },
            ];
            const unreadCounts = new Map([['conv-1', 3]]);
            mockConversationService.findByWorkspace.mockResolvedValue(
                conversations
            );
            mockConversationService.countByWorkspace.mockResolvedValue(2);
            mockConversationService.getUnreadCounts.mockResolvedValue(
                unreadCounts
            );
            mockConversationService.mapList.mockReturnValue([
                mockMappedConversation,
                { ...mockMappedConversation, id: 'conv-2' },
            ]);

            const result = await controller.list(
                workspace,
                operatorId,
                basePagination as any,
                {},
                {},
                {},
                {},
                {},
                {}
            );

            expect(
                mockConversationService.getUnreadCounts
            ).toHaveBeenCalledWith(
                operatorId,
                ['conv-1', 'conv-2'],
                workspace.id
            );
            expect(mockConversationService.mapList).toHaveBeenCalledWith(
                conversations,
                unreadCounts
            );
            expect(result.data).toHaveLength(2);
        });
    });

    describe('counts', () => {
        const waiting = {
            waiting: 6,
            accounts: [{ id: 'account-1', waiting: 6 }],
            chatbots: [{ id: 'chatbot-1', waiting: 6 }],
        };

        it('counts Chờ bạn per channel and agent, and the chats with an order to confirm or an open question', async () => {
            const pendingCustomers = { id: { $in: 'pending-order-subquery' } };
            const askedIn = { id: { $in: 'open-gap-subquery' } };
            mockOrderService.pendingCustomerFilter.mockReturnValue(
                pendingCustomers
            );
            mockKnowledgeGapService.openConversationFilter.mockReturnValue(
                askedIn
            );
            mockConversationService.countWaiting.mockResolvedValue(waiting);
            mockConversationService.countByWorkspace
                .mockResolvedValueOnce(3)
                .mockResolvedValueOnce(2);

            const res = await controller.counts(
                workspace,
                operatorId,
                ENUM_POLICY_ROLE_TYPE.USER
            );

            expect(res.data).toEqual({
                ...waiting,
                pendingOrder: 3,
                openGap: 2,
            });
            expect(mockConversationService.countWaiting).toHaveBeenCalledWith(
                workspaceId
            );
            expect(
                mockConversationService.countByWorkspace
            ).toHaveBeenNthCalledWith(1, workspaceId, {
                $and: [{ contactPoint: { customer: pendingCustomers } }],
            });
            expect(
                mockConversationService.countByWorkspace
            ).toHaveBeenNthCalledWith(2, workspaceId, { $and: [askedIn] });
        });

        it('leaves the order and question counts at 0 for a member who cannot read them', async () => {
            mockAbilityService.can.mockResolvedValue(false);
            mockConversationService.countWaiting.mockResolvedValue(waiting);

            const res = await controller.counts(
                workspace,
                operatorId,
                ENUM_POLICY_ROLE_TYPE.USER
            );

            expect(res.data).toEqual({
                ...waiting,
                pendingOrder: 0,
                openGap: 0,
            });
            expect(
                mockConversationService.countByWorkspace
            ).not.toHaveBeenCalled();
        });
    });

    describe('listMessages', () => {
        it('reports the real conversation total, not the page size', async () => {
            const pageMessages = [
                { id: 'msg-1', dateSent: new Date('2026-01-01') },
                { id: 'msg-2', dateSent: new Date('2026-01-02') },
            ];
            mockConversationMessagingService.listMessages.mockResolvedValue({
                messages: pageMessages,
                conversation: mockConversation,
                total: 137,
            });
            mockConversationMessagingService.buildUserNameMap.mockResolvedValue(
                new Map()
            );
            mockConversationMessagingService.listToolInvocations.mockResolvedValue(
                []
            );
            mockConversationMessagingService.mapMessages.mockReturnValue([]);
            mockPaginationService.totalPage.mockReturnValue(3);

            const result = await controller.listMessages(
                workspace,
                'conv-1',
                1,
                50
            );

            expect(
                mockConversationMessagingService.listMessages
            ).toHaveBeenCalledWith('conv-1', workspaceId, {
                limit: 50,
                offset: 0,
            });
            expect(result._pagination.total).toBe(137);
            expect(mockPaginationService.totalPage).toHaveBeenCalledWith(
                137,
                50
            );
            expect(result._pagination.totalPage).toBe(3);
        });

        it('leaves the newest page open-ended for activities, so a silent turn after the last message shows', async () => {
            const pageMessages = [
                { id: 'msg-1', dateSent: new Date('2026-01-01T10:00:00Z') },
                { id: 'msg-2', dateSent: new Date('2026-01-02T10:00:00Z') },
            ];
            mockConversationMessagingService.listMessages.mockResolvedValue({
                messages: pageMessages,
                conversation: mockConversation,
                total: 120,
            });
            mockConversationMessagingService.buildUserNameMap.mockResolvedValue(
                new Map()
            );
            mockConversationMessagingService.listToolInvocations.mockResolvedValue(
                []
            );
            mockConversationMessagingService.mapMessages.mockReturnValue([]);
            const from = new Date('2026-01-01T09:55:00Z');

            await controller.listMessages(workspace, 'conv-1', 1, 50);
            expect(
                mockConversationMessagingService.listActivities
            ).toHaveBeenLastCalledWith('conv-1', { from, to: undefined });

            // Older pages stay bounded: their windows overlap on the lower
            // buffer, so an open end would draw a later activity twice.
            await controller.listMessages(workspace, 'conv-1', 2, 50);
            expect(
                mockConversationMessagingService.listActivities
            ).toHaveBeenLastCalledWith('conv-1', {
                from,
                to: pageMessages[1].dateSent,
            });
        });

        it('propagates the 404 thrown by the messaging service for a cross-workspace id', async () => {
            mockConversationMessagingService.listMessages.mockRejectedValue(
                new NotFoundException({
                    message: 'conversation.error.notFound',
                    statusCode: 404,
                })
            );

            await expect(
                controller.listMessages(
                    workspace,
                    'conv-other-workspace',
                    1,
                    50
                )
            ).rejects.toBeInstanceOf(NotFoundException);
        });
    });

    describe('get', () => {
        it('should return mapped conversation when found', async () => {
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                mockConversation
            );

            const result = await controller.get(workspace, 'conv-1');

            // The detail endpoint also populates contactPoint + its customer so
            // mapGet can surface customerId without risking ReferenceNotInitializedError.
            expect(
                mockConversationService.findOneByIdInWorkspace
            ).toHaveBeenCalledWith('conv-1', workspaceId, {
                populate: [
                    'account',
                    'chatbot',
                    'contactPoint',
                    'contactPoint.customer',
                ],
            });
            expect(mockConversationService.mapGet).toHaveBeenCalledWith(
                mockConversation
            );
            expect(result).toEqual({ data: mockMappedConversation });
        });

        it('should throw NotFoundException when conversation does not exist', async () => {
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                null
            );

            await expect(
                controller.get(workspace, 'nonexistent-id')
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw NotFoundException (same as non-existent) when conversation belongs to another workspace', async () => {
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                null
            );

            await expect(
                controller.get(workspace, 'conv-in-other-workspace')
            ).rejects.toThrow(NotFoundException);

            expect(
                mockConversationService.findOneByIdInWorkspace
            ).toHaveBeenCalledWith(
                'conv-in-other-workspace',
                workspaceId,
                expect.anything()
            );
        });
    });

    describe('markRead', () => {
        const conversationId = 'conv-1';

        it('throws 404 when conversation is not in caller workspace', async () => {
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                null
            );
            const controllerLocal = buildController();

            await expect(
                controllerLocal.markRead(workspace, conversationId, user)
            ).rejects.toBeInstanceOf(NotFoundException);

            expect(
                mockConversationService.findOneByIdInWorkspace
            ).toHaveBeenCalledWith(conversationId, workspaceId);
            expect(
                mockConversationService.markConversationRead
            ).not.toHaveBeenCalled();
        });

        it('upserts read state when conversation is in caller workspace', async () => {
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                mockConversation
            );
            mockConversationService.markConversationRead.mockResolvedValue(
                undefined
            );
            const controllerLocal = buildController();

            await controllerLocal.markRead(workspace, conversationId, user);

            expect(
                mockConversationService.markConversationRead
            ).toHaveBeenCalledWith(operatorId, conversationId);
        });

        it('logs no activity, since reading is not a change', async () => {
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                mockConversation
            );
            const controllerLocal = buildController();

            await controllerLocal.markRead(workspace, conversationId, user);

            expect(
                mockActivityService.createByUserWithWorkspace
            ).not.toHaveBeenCalled();
        });
    });

    describe('updateStatus, updateBot and updateTimezone', () => {
        it.each([
            [
                'updateStatus',
                { status: ENUM_CONVERSATION_STATUS.RESOLVED },
                'conversation_resolved',
            ],
            ['updateBot', { botEnabled: false }, 'conversation_takeover'],
            ['updateTimezone', { timezone: 'America/New_York' }, 'update'],
        ] as const)(
            '%s names the customer in the activity',
            async (method, dto, action) => {
                mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                    { ...mockConversation, senderName: 'Lan Nguyen' }
                );

                await (controller[method] as any)(
                    workspace,
                    'conv-1',
                    dto,
                    user
                );

                expect(
                    mockActivityService.createByUserWithWorkspace
                ).toHaveBeenCalledWith(user, workspace, {
                    action,
                    subject: ENUM_POLICY_SUBJECT.CONVERSATION,
                    metadata: { id: 'conv-1', name: 'Lan Nguyen' },
                });
            }
        );
    });

    describe('updateStatus', () => {
        it('should update lifecycle status and return mapped result', async () => {
            const dto = {
                status: ENUM_CONVERSATION_STATUS.RESOLVED,
                reason: 'Issue resolved',
            };
            const updated = {
                ...mockConversation,
                status: ENUM_CONVERSATION_STATUS.RESOLVED,
            };

            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                mockConversation
            );
            mockConversationService.updateStatus.mockResolvedValue(updated);

            const result = await controller.updateStatus(
                workspace,
                'conv-1',
                dto as any,
                user
            );

            expect(
                mockConversationService.findOneByIdInWorkspace
            ).toHaveBeenCalledWith('conv-1', workspaceId);
            expect(mockConversationService.updateStatus).toHaveBeenCalledWith(
                'conv-1',
                ENUM_CONVERSATION_STATUS.RESOLVED,
                'Issue resolved'
            );
            expect(result).toEqual({ data: mockMappedConversation });
        });

        it('should not notify operators on a lifecycle change', async () => {
            const dto = { status: ENUM_CONVERSATION_STATUS.RESOLVED };

            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                mockConversation
            );
            mockConversationService.updateStatus.mockResolvedValue(
                mockConversation
            );

            await controller.updateStatus(
                workspace,
                'conv-1',
                dto as any,
                user
            );

            expect(
                mockConversationService.notifyOperators
            ).not.toHaveBeenCalled();
        });

        it('should throw NotFoundException when conversation does not exist', async () => {
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                null
            );

            await expect(
                controller.updateStatus(
                    workspace,
                    'nonexistent-id',
                    {
                        status: ENUM_CONVERSATION_STATUS.RESOLVED,
                    } as any,
                    user
                )
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw NotFoundException (same as non-existent) when conversation belongs to another workspace', async () => {
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                null
            );

            await expect(
                controller.updateStatus(
                    workspace,
                    'conv-in-other-workspace',
                    { status: ENUM_CONVERSATION_STATUS.RESOLVED } as any,
                    user
                )
            ).rejects.toThrow(NotFoundException);

            expect(mockConversationService.updateStatus).not.toHaveBeenCalled();
        });
    });

    describe('activity action', () => {
        // The ORM changes the loaded entity in place, so the controller must
        // read the old value before the service runs.
        it.each([
            [
                'updateStatus',
                'updateStatus',
                { status: ENUM_CONVERSATION_STATUS.RESOLVED },
                'conversation_resolved',
            ],
            [
                'updateBot',
                'setBotEnabled',
                { botEnabled: false },
                'conversation_takeover',
            ],
        ] as const)(
            '%s logs the change, not a plain update',
            async (handler, serviceMethod, dto, action) => {
                const conversation = { ...mockConversation };
                mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                    conversation
                );
                mockConversationService[serviceMethod].mockImplementation(
                    async () => Object.assign(conversation, dto)
                );

                await controller[handler](
                    workspace,
                    'conv-1',
                    dto as any,
                    user
                );

                expect(
                    mockActivityService.createByUserWithWorkspace
                ).toHaveBeenCalledWith(
                    user,
                    workspace,
                    expect.objectContaining({ action })
                );
            }
        );
    });

    describe('updateTimezone', () => {
        it('sets the timezone, or clears it with null', async () => {
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                mockConversation
            );
            mockConversationService.setTimezone.mockResolvedValue(
                mockConversation
            );

            for (const timezone of ['America/New_York', null]) {
                const result = await controller.updateTimezone(
                    workspace,
                    'conv-1',
                    { timezone },
                    user
                );
                expect(
                    mockConversationService.setTimezone
                ).toHaveBeenLastCalledWith('conv-1', timezone);
                expect(result).toEqual({ data: mockMappedConversation });
            }
        });

        it('throws NotFoundException for a conversation outside the workspace', async () => {
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                null
            );

            await expect(
                controller.updateTimezone(
                    workspace,
                    'conv-in-other-workspace',
                    { timezone: null },
                    user
                )
            ).rejects.toThrow(NotFoundException);
            expect(mockConversationService.setTimezone).not.toHaveBeenCalled();
        });
    });

    describe('updateBot', () => {
        it('should toggle the bot and return mapped result without notifying', async () => {
            const dto = { botEnabled: false, reason: 'Handling myself' };
            const updated = { ...mockConversation, botEnabled: false };

            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                mockConversation
            );
            mockConversationService.setBotEnabled.mockResolvedValue(updated);

            const result = await controller.updateBot(
                workspace,
                'conv-1',
                dto as any,
                user
            );

            expect(
                mockConversationService.findOneByIdInWorkspace
            ).toHaveBeenCalledWith('conv-1', workspaceId);
            expect(mockConversationService.setBotEnabled).toHaveBeenCalledWith(
                'conv-1',
                false,
                'Handling myself'
            );
            expect(
                mockConversationService.notifyOperators
            ).not.toHaveBeenCalled();
            expect(result).toEqual({ data: mockMappedConversation });
        });

        it('should throw NotFoundException when conversation does not exist', async () => {
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                null
            );

            await expect(
                controller.updateBot(
                    workspace,
                    'nonexistent-id',
                    {
                        botEnabled: true,
                    } as any,
                    user
                )
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw NotFoundException (same as non-existent) when conversation belongs to another workspace', async () => {
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                null
            );

            await expect(
                controller.updateBot(
                    workspace,
                    'conv-in-other-workspace',
                    { botEnabled: true } as any,
                    user
                )
            ).rejects.toThrow(NotFoundException);

            expect(
                mockConversationService.setBotEnabled
            ).not.toHaveBeenCalled();
        });
    });

    describe('sendMessage', () => {
        const dto = { text: 'Hi! How can I help?', replyToMessageId: 'msg-q' };
        const sentMessage = {
            id: 'msg-1',
            text: dto.text,
        };
        const mappedMessage = { id: 'msg-1', text: dto.text } as any;

        it('sends the operator reply and returns the mapped message', async () => {
            mockConversationMessagingService.sendOperatorReply.mockResolvedValue(
                sentMessage
            );
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue(
                mockConversation
            );
            mockConversationMessagingService.buildUserNameMap.mockResolvedValue(
                new Map()
            );
            mockConversationMessagingService.mapMessage.mockReturnValue(
                mappedMessage
            );

            const result = await controller.sendMessage(
                workspace,
                'conv-1',
                dto as any,
                user
            );

            expect(
                mockConversationMessagingService.sendOperatorReply
            ).toHaveBeenCalledWith(
                'conv-1',
                workspaceId,
                operatorId,
                dto.text,
                undefined,
                'msg-q'
            );
            expect(
                mockConversationService.findOneByIdInWorkspace
            ).toHaveBeenCalledWith('conv-1', workspaceId);
            expect(result).toEqual({ data: mappedMessage });
        });

        it('names the customer in the activity, not the platform sender id', async () => {
            mockConversationMessagingService.sendOperatorReply.mockResolvedValue(
                sentMessage
            );
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue({
                ...mockConversation,
                senderName: 'Lan Nguyen',
            });
            mockConversationMessagingService.buildUserNameMap.mockResolvedValue(
                new Map()
            );

            await controller.sendMessage(workspace, 'conv-1', dto as any, user);

            expect(
                mockActivityService.createByUserWithWorkspace
            ).toHaveBeenCalledWith(user, workspace, {
                action: 'create',
                subject: ENUM_POLICY_SUBJECT.CONVERSATION,
                metadata: { id: 'conv-1', name: 'Lan Nguyen' },
            });
        });

        it('propagates the 404 thrown for a conversation in another workspace', async () => {
            mockConversationMessagingService.sendOperatorReply.mockRejectedValue(
                new NotFoundException({
                    message: 'conversation.error.notFound',
                    statusCode: 404,
                })
            );

            await expect(
                controller.sendMessage(
                    workspace,
                    'conv-other-workspace',
                    dto as any,
                    user
                )
            ).rejects.toBeInstanceOf(NotFoundException);

            expect(
                mockActivityService.createByUserWithWorkspace
            ).not.toHaveBeenCalled();
        });
    });

    describe('reactToMessage', () => {
        const dto = { emoji: '❤️', action: 'react' as const };
        const reactedMessage = { id: 'msg-1', reactions: [] } as any;

        it('reacts to the message and returns the result', async () => {
            mockConversationMessagingService.reactToMessage.mockResolvedValue(
                reactedMessage
            );

            const result = await controller.reactToMessage(
                workspace,
                'conv-1',
                'msg-1',
                dto as any,
                user
            );

            expect(
                mockConversationMessagingService.reactToMessage
            ).toHaveBeenCalledWith({
                conversationId: 'conv-1',
                workspaceId,
                messageId: 'msg-1',
                emoji: dto.emoji,
                action: dto.action,
                operatorUserId: operatorId,
            });
            expect(result).toEqual({ data: reactedMessage });
        });

        it('names the customer in the activity, not the conversation id', async () => {
            mockConversationMessagingService.reactToMessage.mockResolvedValue(
                reactedMessage
            );
            mockConversationService.findOneByIdInWorkspace.mockResolvedValue({
                ...mockConversation,
                senderName: 'Lan Nguyen',
            });

            await controller.reactToMessage(
                workspace,
                'conv-1',
                'msg-1',
                dto as any,
                user
            );

            expect(
                mockActivityService.createByUserWithWorkspace
            ).toHaveBeenCalledWith(user, workspace, {
                action: 'update',
                subject: ENUM_POLICY_SUBJECT.CONVERSATION,
                metadata: { id: 'conv-1', name: 'Lan Nguyen' },
            });
        });

        it('propagates the 404 thrown for a conversation in another workspace', async () => {
            mockConversationMessagingService.reactToMessage.mockRejectedValue(
                new NotFoundException({
                    message: 'conversation.error.notFound',
                    statusCode: 404,
                })
            );

            await expect(
                controller.reactToMessage(
                    workspace,
                    'conv-other-workspace',
                    'msg-1',
                    dto as any,
                    user
                )
            ).rejects.toBeInstanceOf(NotFoundException);

            expect(
                mockActivityService.createByUserWithWorkspace
            ).not.toHaveBeenCalled();
        });
    });
});
