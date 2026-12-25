import {
    BadRequestException,
    ForbiddenException,
    NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthImpersonationReadOnlyInterceptor } from '../../../src/modules/auth/interceptors/auth.impersonation-read-only.interceptor';
import { CustomerWorkspaceController } from '../../../src/modules/customer/controllers/customer.workspace.controller';
import { ENUM_ACTIVITY_ACTION } from '../../../src/modules/activity/enums/activity.enum';
import { ENUM_POLICY_SUBJECT } from '../../../src/modules/policy/enums/policy.enum';

// The unit-level test covers the controller's own logic. Cross-workspace tenant
// isolation (returning 404 when looking up a customer from another workspace),
// 401 (no auth), and 403 (no membership) are enforced by the Nest guards
// stacked on the route — @AuthJwtAccessProtected, @WorkspaceMemberOrOwnerProtected,
// @WorkspacePolicyAbilityProtected — and are validated by their respective guard
// specs. An e2e harness would be required to assert the full HTTP contract; that
// is intentionally out of scope for this unit spec.
//
// What we *can* assert here at the unit level:
//   - GET returns the mapped customer
//   - GET throws NotFoundException (-> 404, not 403) when service returns null,
//     which is the tenant-isolation contract: "exists-elsewhere" should look
//     identical to "doesn't exist" to the caller.
//   - PATCH delegates to the service with the body, returns the mapped result
//   - PATCH only sends the editable-field DTO (class-validator strips unknown
//     fields when whitelisting is configured; we verify the controller passes
//     through whatever the framework gave it).

const mockCustomerService = {
    findByWorkspace: jest.fn(),
    countByWorkspace: jest.fn(),
    mapList: jest.fn(),
    summarizeConversations: jest.fn(),
    findOneById: jest.fn(),
    findOneByIdInWorkspace: jest.fn(),
    update: jest.fn(),
    mapWorkspaceGet: jest.fn(),
};

const mockMergeSuggestionService = {
    unmerge: jest.fn(),
};

const mockActivityService = {
    createByUserWithWorkspace: jest.fn(),
};

const mockErasureService = {
    erase: jest.fn(),
};

const mockMarketingService = {
    customerListFilter: jest.fn(() => ({})),
    summarize: jest.fn(async () => new Map()),
};

const mockTagAssignmentService = {
    customerListFilter: jest.fn(),
    tagIdsByCustomer: jest.fn(async () => new Map()),
};

const mockArrivalService = {
    customerListFilter: jest.fn(),
};

const mockPaginationService = {
    totalPage: jest.fn((total: number, limit: number) =>
        Math.ceil(total / limit)
    ),
};

function buildController(): CustomerWorkspaceController {
    return new CustomerWorkspaceController(
        mockCustomerService as any,
        mockMergeSuggestionService as any,
        mockActivityService as any,
        mockPaginationService as any,
        mockErasureService as any,
        mockMarketingService as any,
        mockTagAssignmentService as any,
        mockArrivalService as any
    );
}

const SOURCE_ID = '0193a5d2-7c1e-7b3a-9f1e-2b8c4d6e8f10';
const TAG_VIP = '0193a5d2-7c1e-7b3a-9f1e-2b8c4d6e8f11';
const TAG_CALL = '0193a5d2-7c1e-7b3a-9f1e-2b8c4d6e8f12';

describe('CustomerWorkspaceController', () => {
    let controller: CustomerWorkspaceController;

    const customerEntity = {
        id: 'cust-1',
        name: 'Alice',
        phone: '+84 909',
        email: 'a@b.co',
        language: 'vi',
        notes: 'VIP',
        createdAt: new Date('2026-06-15T00:00:00Z'),
    };
    const mappedDto = {
        id: 'cust-1',
        name: 'Alice',
        phone: '+84 909',
        email: 'a@b.co',
        language: 'vi',
        notes: 'VIP',
        createdAt: customerEntity.createdAt,
    };
    const user = { id: 'user-1', email: 'op@acme.test' } as any;

    beforeEach(() => {
        jest.clearAllMocks();
        controller = buildController();
        mockCustomerService.mapWorkspaceGet.mockReturnValue(mappedDto);
    });

    describe('GET /:workspace/customers', () => {
        it('lists the workspace customers a page at a time, with the search', async () => {
            mockCustomerService.findByWorkspace.mockResolvedValue([
                customerEntity,
            ]);
            mockCustomerService.countByWorkspace.mockResolvedValue(45);
            mockCustomerService.mapList.mockReturnValue([mappedDto]);
            mockCustomerService.summarizeConversations.mockResolvedValue(
                new Map()
            );
            const search = { $or: [{ name: { $ilike: '%ali%' } }] };

            const result = await controller.list(
                { id: 'ws-1' } as any,
                {
                    _search: search,
                    _limit: 20,
                    _offset: 20,
                    _order: { createdAt: 'desc' },
                } as any
            );

            expect(mockCustomerService.findByWorkspace).toHaveBeenCalledWith(
                'ws-1',
                search,
                {
                    paging: { limit: 20, offset: 20 },
                    // id breaks ties, so rows with the same createdAt keep
                    // their place from page to page.
                    order: { createdAt: 'desc', id: 'DESC' },
                }
            );
            expect(mockCustomerService.countByWorkspace).toHaveBeenCalledWith(
                'ws-1',
                search
            );
            expect(result).toEqual({
                _pagination: { total: 45, totalPage: 3 },
                data: [mappedDto],
            });
        });

        it("adds each listed customer's conversation count and channels", async () => {
            const summaries = new Map([
                [
                    'cust-1',
                    { conversationCount: 2, channels: ['FACEBOOK_PAGE'] },
                ],
            ]);
            mockCustomerService.findByWorkspace.mockResolvedValue([
                customerEntity,
            ]);
            mockCustomerService.countByWorkspace.mockResolvedValue(1);
            mockCustomerService.summarizeConversations.mockResolvedValue(
                summaries
            );
            mockCustomerService.mapList.mockReturnValue([mappedDto]);

            await controller.list(
                { id: 'ws-1' } as any,
                {
                    _search: {},
                    _limit: 20,
                    _offset: 0,
                    _order: {},
                } as any
            );

            expect(
                mockCustomerService.summarizeConversations
            ).toHaveBeenCalledWith(['cust-1'], 'ws-1');
            expect(mockCustomerService.mapList).toHaveBeenCalledWith(
                [customerEntity],
                summaries,
                expect.any(Map),
                expect.any(Map)
            );
        });

        it('filters by the marketing labels and returns them on each row', async () => {
            const labelFind = { $and: [{ label: true }] };
            mockMarketingService.customerListFilter.mockReturnValue(labelFind);
            const marketing = new Map([
                ['cust-1', { stage: 'ASKED_PRICE', permission: 'GRANTED' }],
            ]);
            mockMarketingService.summarize.mockResolvedValue(marketing as any);
            mockCustomerService.findByWorkspace.mockResolvedValue([
                customerEntity,
            ]);
            mockCustomerService.countByWorkspace.mockResolvedValue(1);
            mockCustomerService.summarizeConversations.mockResolvedValue(
                new Map()
            );
            mockCustomerService.mapList.mockReturnValue([mappedDto]);
            const search = { $or: [{ name: { $ilike: '%ali%' } }] };

            await controller.list(
                { id: 'ws-1' } as any,
                { _search: search, _limit: 20, _offset: 0, _order: {} } as any,
                { stage: { $in: ['NEW', 'ASKED_PRICE'] } },
                { permission: { $in: ['STOPPED'] } },
                { dormant: { $in: [true] } },
                { source: SOURCE_ID }
            );

            expect(
                mockMarketingService.customerListFilter
            ).toHaveBeenCalledWith({
                stages: ['NEW', 'ASKED_PRICE'],
                permissions: ['STOPPED'],
                dormant: true,
                sourceId: SOURCE_ID,
            });
            const find = { ...search, ...labelFind };
            expect(mockCustomerService.findByWorkspace).toHaveBeenCalledWith(
                'ws-1',
                find,
                expect.anything()
            );
            expect(mockCustomerService.countByWorkspace).toHaveBeenCalledWith(
                'ws-1',
                find
            );
            expect(mockMarketingService.summarize).toHaveBeenCalledWith([
                'cust-1',
            ]);
            expect(mockCustomerService.mapList).toHaveBeenCalledWith(
                [customerEntity],
                expect.any(Map),
                marketing,
                expect.any(Map)
            );
        });

        it("returns each listed customer's tag ids", async () => {
            const tagIds = new Map([['cust-1', [TAG_VIP]]]);
            mockTagAssignmentService.tagIdsByCustomer.mockResolvedValue(
                tagIds as any
            );
            mockCustomerService.findByWorkspace.mockResolvedValue([
                customerEntity,
            ]);
            mockCustomerService.countByWorkspace.mockResolvedValue(1);
            mockCustomerService.summarizeConversations.mockResolvedValue(
                new Map()
            );
            mockCustomerService.mapList.mockReturnValue([mappedDto]);

            await controller.list(
                { id: 'ws-1' } as any,
                { _search: {}, _limit: 20, _offset: 0, _order: {} } as any
            );

            expect(
                mockTagAssignmentService.tagIdsByCustomer
            ).toHaveBeenCalledWith(['cust-1']);
            expect(mockCustomerService.mapList).toHaveBeenCalledWith(
                [customerEntity],
                expect.any(Map),
                expect.any(Map),
                tagIds
            );
        });

        it('filters by any of the tags, next to the marketing labels', async () => {
            const labelFind = { $and: [{ label: true }] };
            const tagFind = { id: { $in: ['subquery'] } };
            mockMarketingService.customerListFilter.mockReturnValue(labelFind);
            mockTagAssignmentService.customerListFilter.mockReturnValue(
                tagFind
            );
            mockCustomerService.findByWorkspace.mockResolvedValue([]);
            mockCustomerService.countByWorkspace.mockResolvedValue(0);
            mockCustomerService.summarizeConversations.mockResolvedValue(
                new Map()
            );
            mockCustomerService.mapList.mockReturnValue([]);
            const search = { $or: [{ name: { $ilike: '%ali%' } }] };

            await controller.list(
                { id: 'ws-1' } as any,
                { _search: search, _limit: 20, _offset: 0, _order: {} } as any,
                { stage: { $in: ['NEW'] } },
                undefined,
                undefined,
                undefined,
                { tag: `${TAG_VIP}, ${TAG_CALL}` }
            );

            expect(
                mockTagAssignmentService.customerListFilter
            ).toHaveBeenCalledWith([TAG_VIP, TAG_CALL]);
            const find = { ...search, $and: [labelFind, tagFind] };
            expect(mockCustomerService.findByWorkspace).toHaveBeenCalledWith(
                'ws-1',
                find,
                expect.anything()
            );
            expect(mockCustomerService.countByWorkspace).toHaveBeenCalledWith(
                'ws-1',
                find
            );
        });

        it('filters on Đến từ: the kinds asked, or one source from Khách đến từ', async () => {
            const labelFind = { $and: [{ id: { $in: ['label'] } }] };
            const arrivalFind = { id: { $in: ['arrivals'] } };
            mockMarketingService.customerListFilter.mockReturnValue(labelFind);
            mockArrivalService.customerListFilter.mockReturnValue(arrivalFind);
            mockCustomerService.findByWorkspace.mockResolvedValue([]);
            mockCustomerService.countByWorkspace.mockResolvedValue(0);
            mockCustomerService.summarizeConversations.mockResolvedValue(
                new Map()
            );
            mockCustomerService.mapList.mockReturnValue([]);
            const paging = {
                _search: {},
                _limit: 20,
                _offset: 0,
                _order: {},
            } as any;

            await controller.list(
                { id: 'ws-1' } as any,
                paging,
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                { arrival: { $in: ['AD', 'WEBSITE'] } }
            );
            expect(
                mockArrivalService.customerListFilter
            ).toHaveBeenLastCalledWith('ws-1', {
                kinds: ['AD', 'WEBSITE'],
                source: undefined,
            });
            expect(mockCustomerService.countByWorkspace).toHaveBeenCalledWith(
                'ws-1',
                { $and: [labelFind, arrivalFind] }
            );

            // The key keeps any colon after the kind.
            await controller.list(
                { id: 'ws-1' } as any,
                paging,
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                { arrivalSource: 'WEBSITE:shop.vn/a:b' }
            );
            expect(
                mockArrivalService.customerListFilter
            ).toHaveBeenLastCalledWith('ws-1', {
                kinds: undefined,
                source: { kind: 'WEBSITE', key: 'shop.vn/a:b' },
            });
        });

        it.each([
            ['an unknown kind', 'SHOPEE:abc'],
            ['no key', 'AD:'],
            ['a repeated source', ['AD:1', 'AD:2']],
        ])('rejects a Đến từ source with %s', async (_case, value) => {
            await expect(
                controller.list(
                    { id: 'ws-1' } as any,
                    { _search: {}, _limit: 20, _offset: 0, _order: {} } as any,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    { arrivalSource: value }
                )
            ).rejects.toBeInstanceOf(BadRequestException);
        });

        it('does not filter on tags when none are asked', async () => {
            mockCustomerService.findByWorkspace.mockResolvedValue([]);
            mockCustomerService.countByWorkspace.mockResolvedValue(0);
            mockCustomerService.summarizeConversations.mockResolvedValue(
                new Map()
            );
            mockCustomerService.mapList.mockReturnValue([]);

            await controller.list(
                { id: 'ws-1' } as any,
                { _search: {}, _limit: 20, _offset: 0, _order: {} } as any
            );

            expect(
                mockTagAssignmentService.customerListFilter
            ).not.toHaveBeenCalled();
        });

        it.each([
            ['a tag that is not an id', 'not-a-uuid'],
            ['a blank tag in the list', `${TAG_VIP},,${TAG_CALL}`],
            ['a repeated tag param', [TAG_VIP, TAG_CALL]],
        ])('rejects %s', async (_case, value) => {
            await expect(
                controller.list(
                    { id: 'ws-1' } as any,
                    { _search: {}, _limit: 20, _offset: 0, _order: {} } as any,
                    undefined,
                    undefined,
                    undefined,
                    undefined,
                    { tag: value }
                )
            ).rejects.toBeInstanceOf(BadRequestException);
            expect(mockCustomerService.findByWorkspace).not.toHaveBeenCalled();
        });

        it('does not filter on Lâu không nhắn when both values or none are asked', async () => {
            mockCustomerService.findByWorkspace.mockResolvedValue([]);
            mockCustomerService.countByWorkspace.mockResolvedValue(0);
            mockCustomerService.summarizeConversations.mockResolvedValue(
                new Map()
            );
            mockCustomerService.mapList.mockReturnValue([]);

            await controller.list(
                { id: 'ws-1' } as any,
                { _search: {}, _limit: 20, _offset: 0, _order: {} } as any,
                undefined,
                undefined,
                { dormant: { $in: [true, false] } }
            );

            expect(
                mockMarketingService.customerListFilter
            ).toHaveBeenCalledWith({
                stages: undefined,
                permissions: undefined,
                dormant: undefined,
                sourceId: undefined,
            });
        });
        it.each([
            ['a repeated source', [SOURCE_ID, SOURCE_ID]],
            ['a source that is not an id', 'not-a-uuid'],
        ])('rejects %s', async (_case, value) => {
            await expect(
                controller.list(
                    { id: 'ws-1' } as any,
                    { _search: {}, _limit: 20, _offset: 0, _order: {} } as any,
                    undefined,
                    undefined,
                    undefined,
                    { source: value }
                )
            ).rejects.toBeInstanceOf(BadRequestException);
            expect(mockCustomerService.findByWorkspace).not.toHaveBeenCalled();
        });
    });

    describe('GET /:workspace/customers/:id', () => {
        it('returns the mapped customer DTO when found in the workspace', async () => {
            mockCustomerService.findOneByIdInWorkspace.mockResolvedValue(
                customerEntity
            );

            const result = await controller.get(
                { id: 'ws-1' } as any,
                'cust-1'
            );

            // BOLA-safe lookup: service is asked for (id, workspaceId), never id alone.
            expect(
                mockCustomerService.findOneByIdInWorkspace
            ).toHaveBeenCalledWith('cust-1', 'ws-1');
            expect(mockCustomerService.mapWorkspaceGet).toHaveBeenCalledWith(
                customerEntity
            );
            expect(result).toEqual({ data: mappedDto });
        });

        it('throws NotFoundException (not 403) when the customer does not exist in this workspace — collapses missing + cross-workspace into one 404', async () => {
            mockCustomerService.findOneByIdInWorkspace.mockResolvedValue(null);

            await expect(
                controller.get({ id: 'ws-1' } as any, 'cust-from-other-ws')
            ).rejects.toBeInstanceOf(NotFoundException);
            // The mapper must NOT be called when the workspace-scoped lookup
            // returns nothing — that's how cross-workspace access is silenced.
            expect(mockCustomerService.mapWorkspaceGet).not.toHaveBeenCalled();
        });
    });

    describe('PATCH /:workspace/customers/:id', () => {
        it('forwards the editable fields to the service and returns the mapped result', async () => {
            const dto = {
                name: 'New Name',
                phone: '+84 1234',
                email: 'new@example.com',
                language: 'en',
                notes: 'Updated notes',
            };
            const updated = { ...customerEntity, ...dto };
            mockCustomerService.update.mockResolvedValue(updated);
            mockCustomerService.mapWorkspaceGet.mockReturnValue({
                ...mappedDto,
                ...dto,
            });

            const result = await controller.update(
                { id: 'ws-1' } as any,
                'cust-1',
                dto as any,
                user
            );

            // BOLA-safe: workspaceId is passed through so the service can
            // refuse to patch a customer that lives elsewhere.
            expect(mockCustomerService.update).toHaveBeenCalledWith(
                'cust-1',
                dto,
                'ws-1'
            );
            expect(result.data.name).toBe('New Name');
            expect(result.data.email).toBe('new@example.com');
            // The audit log is append-only: it keeps ids, not names.
            expect(
                mockActivityService.createByUserWithWorkspace
            ).toHaveBeenCalledWith(
                user,
                { id: 'ws-1' },
                {
                    action: ENUM_ACTIVITY_ACTION.UPDATE,
                    subject: ENUM_POLICY_SUBJECT.CUSTOMER,
                    metadata: { id: updated.id },
                }
            );
        });

        it('propagates NotFoundException from the service when target customer is gone', async () => {
            mockCustomerService.update.mockRejectedValue(
                new NotFoundException({
                    message: 'customer.error.notFound',
                    statusCode: 404,
                })
            );

            await expect(
                controller.update(
                    { id: 'ws-1' } as any,
                    'cust-missing',
                    { name: 'x' } as any,
                    user
                )
            ).rejects.toBeInstanceOf(NotFoundException);
        });

        it('passes only the DTO it received — the DTO whitelist enforced by class-validator drops unknown fields before the controller sees them', async () => {
            // We can't simulate the global ValidationPipe here, but we can
            // assert the controller is a thin pass-through that doesn't add
            // or strip fields itself. That's the unit-level invariant.
            const dto = { name: 'A' };
            mockCustomerService.update.mockResolvedValue({
                ...customerEntity,
                ...dto,
            });

            await controller.update(
                { id: 'ws-1' } as any,
                'cust-1',
                dto as any,
                user
            );

            expect(mockCustomerService.update).toHaveBeenCalledWith(
                'cust-1',
                dto,
                'ws-1'
            );
            // Exactly one positional arg shape — no mutation of the patch body:
            const [, patch] = mockCustomerService.update.mock.calls[0];
            expect(Object.keys(patch)).toEqual(['name']);
        });
    });

    describe('DELETE /:workspace/customers/:id', () => {
        const summary = {
            customers: 2,
            contactPoints: 3,
            conversations: 4,
            messages: 20,
            mediaFiles: 1,
        };

        it('erases inside the route workspace and returns the counts', async () => {
            mockErasureService.erase.mockResolvedValue(summary);
            const workspace = { id: 'ws-1' } as any;

            const res = await controller.erase(workspace, 'cust-1', user);

            // The service writes the ERASE audit row inside its transaction.
            expect(mockErasureService.erase).toHaveBeenCalledWith(
                'cust-1',
                workspace,
                user
            );
            expect(res).toEqual({ data: summary });
        });

        it('propagates the 404 when the customer is not found', async () => {
            mockErasureService.erase.mockRejectedValue(new NotFoundException());

            await expect(
                controller.erase({ id: 'ws-1' } as any, 'cust-x', user)
            ).rejects.toBeInstanceOf(NotFoundException);
        });

        it('is refused to an admin impersonating the user', () => {
            const interceptor = new AuthImpersonationReadOnlyInterceptor(
                new Reflector()
            );
            const context = {
                getType: () => 'http',
                getHandler: () => CustomerWorkspaceController.prototype.erase,
                getClass: () => CustomerWorkspaceController,
                switchToHttp: () => ({
                    getRequest: () => ({
                        method: 'DELETE',
                        user: { impersonatedBy: 'admin-1' },
                    }),
                }),
            } as any;

            expect(() =>
                interceptor.intercept(context, { handle: jest.fn() } as any)
            ).toThrow(ForbiddenException);
        });
    });
});
