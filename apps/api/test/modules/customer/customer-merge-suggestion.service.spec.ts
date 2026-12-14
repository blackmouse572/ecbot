import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CUSTOMER_FACT_MAX } from '../../../src/modules/customer/constants/customer-fact.constant';
import { ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS } from '../../../src/modules/customer/enums/customer.enum';
import { CustomerMergeSuggestionService } from '../../../src/modules/customer/services/customer-merge-suggestion.service';
import { ProductGroupRepository } from '../../../src/modules/order/repository/repositories/product-group.repository';

// Unit tests for the CustomerMergeSuggestionService. We mock the EntityManager
// and the per-aggregate repositories so the test stays at the service level —
// the canonicalization, idempotency, and orchestration rules are pure logic
// that should hold independently of the ORM.

type Where = Record<string, any>;

// Moving orders between customers recomputes the learned repurchase cycles;
// that SQL is covered by the order e2e, so here we only check the call.
const refreshCycles = jest
    .spyOn(
        ProductGroupRepository.prototype,
        'refreshLearnedRepurchaseDaysOfOrders'
    )
    .mockResolvedValue(undefined);

function makeEm() {
    // Simple recorded-calls mock for the MikroORM EntityManager surface the
    // service touches.
    return {
        find: jest.fn(),
        findOne: jest.fn(),
        count: jest.fn(),
        persist: jest.fn(),
        persistAndFlush: jest.fn().mockResolvedValue(undefined),
        flush: jest.fn().mockResolvedValue(undefined),
        nativeUpdate: jest.fn().mockResolvedValue(0),
        getReference: jest.fn((_entity: any, id: string) => ({ id })),
        transactional: jest.fn(),
    } as any;
}

function makeService(em: any, suggestionRepo: any, deps: any = {}) {
    const customerRepo = {} as any;
    const contactPointRepo = {} as any;
    const tagAssignmentRepo = deps.tagAssignmentRepo ?? ({} as any);
    const notificationService = { create: jest.fn().mockResolvedValue({}) };
    const workspaceMemberRepo = {
        findActiveByWorkspace: jest.fn().mockResolvedValue([]),
    };
    const customerMarketing = {
        mergeInto: jest.fn().mockResolvedValue({
            createdReactions: [{ id: 'react-copy' }],
            replacedReactions: [
                {
                    id: 'react-a',
                    until: '2026-12-01T00:00:00.000Z',
                    reason: 'x',
                },
            ],
        }),
        revertMergedReactions: jest.fn().mockResolvedValue(undefined),
        summarize: jest.fn().mockResolvedValue(new Map()),
        ...deps.customerMarketing,
    };
    const service = new CustomerMergeSuggestionService(
        em,
        suggestionRepo,
        customerRepo,
        contactPointRepo,
        tagAssignmentRepo,
        notificationService as any,
        workspaceMemberRepo as any,
        { setMessage: jest.fn((key: string) => key) } as any,
        customerMarketing as any,
        deps.conversationRepo,
        deps.orderRepo
    );
    return {
        service,
        notificationService,
        workspaceMemberRepo,
        customerMarketing,
    };
}

describe('CustomerMergeSuggestionService', () => {
    describe('detectAndUpsert', () => {
        it('skips when the value is null or empty string', async () => {
            const em = makeEm();
            const suggestionRepo = { findOneByPair: jest.fn() };
            const { service } = makeService(em, suggestionRepo);

            const r1 = await service.detectAndUpsert({
                workspaceId: 'ws-1',
                customerId: 'cust-1',
                field: 'phone',
                value: '',
            });
            const r2 = await service.detectAndUpsert({
                workspaceId: 'ws-1',
                customerId: 'cust-1',
                field: 'phone',
                value: null,
            });

            expect(r1).toEqual([]);
            expect(r2).toEqual([]);
            expect(em.find).not.toHaveBeenCalled();
            expect(suggestionRepo.findOneByPair).not.toHaveBeenCalled();
        });

        it('returns [] when no other customer matches the field value', async () => {
            const em = makeEm();
            em.find.mockResolvedValue([]); // no candidates
            const suggestionRepo = { findOneByPair: jest.fn() };
            const { service } = makeService(em, suggestionRepo);

            const result = await service.detectAndUpsert({
                workspaceId: 'ws-1',
                customerId: 'cust-1',
                field: 'phone',
                value: '0901',
            });

            expect(result).toEqual([]);
            // The em.find call filters with mergedIntoCustomerId: null so soft-
            // merged customers are excluded from the candidate set — assert it.
            const whereArg = em.find.mock.calls[0][1] as Where;
            expect(whereArg.mergedIntoCustomerId).toBeNull();
            expect(whereArg.deletedAt).toBeNull();
            expect(whereArg.id).toEqual({ $ne: 'cust-1' });
            expect(whereArg.phone).toBe('0901');
            expect(suggestionRepo.findOneByPair).not.toHaveBeenCalled();
        });

        it('canonicalizes the pair to (min(id), max(id)) regardless of which customerId is passed in', async () => {
            // Customer ids are sorted lexicographically — 'cust-A' < 'cust-B'.
            const em = makeEm();
            em.find.mockResolvedValue([{ id: 'cust-A' }]); // candidate
            const suggestionRepo = {
                findOneByPair: jest.fn().mockResolvedValue(null),
            };
            const { service } = makeService(em, suggestionRepo);

            // Caller invokes from the perspective of cust-B (the *changed* customer).
            await service.detectAndUpsert({
                workspaceId: 'ws-1',
                customerId: 'cust-B',
                field: 'phone',
                value: '0901',
            });

            expect(suggestionRepo.findOneByPair).toHaveBeenCalledWith(
                'ws-1',
                'cust-A',
                'cust-B',
                'phone'
            );
        });

        it('is idempotent — running twice for the same (pair, field) returns the same suggestion and creates no duplicate', async () => {
            const existing = {
                id: 'sugg-1',
                status: ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS.PENDING,
            };
            const em = makeEm();
            em.find.mockResolvedValue([{ id: 'cust-A' }]); // candidate
            const suggestionRepo = {
                findOneByPair: jest.fn().mockResolvedValue(existing),
            };
            const { service, workspaceMemberRepo } = makeService(
                em,
                suggestionRepo
            );

            const r1 = await service.detectAndUpsert({
                workspaceId: 'ws-1',
                customerId: 'cust-B',
                field: 'phone',
                value: '0901',
            });
            const r2 = await service.detectAndUpsert({
                workspaceId: 'ws-1',
                customerId: 'cust-B',
                field: 'phone',
                value: '0901',
            });

            expect(r1[0]).toBe(existing);
            expect(r2[0]).toBe(existing);
            // persistAndFlush should NEVER be called when the suggestion exists.
            expect(em.persistAndFlush).not.toHaveBeenCalled();
            // No new notification on second invocation.
            expect(
                workspaceMemberRepo.findActiveByWorkspace
            ).not.toHaveBeenCalled();
        });

        it('on first-time creation persists the suggestion AND fires the operator notification', async () => {
            const em = makeEm();
            em.find.mockResolvedValue([{ id: 'cust-A' }]); // candidate
            const suggestionRepo = {
                findOneByPair: jest.fn().mockResolvedValue(null),
            };
            const { service, notificationService, workspaceMemberRepo } =
                makeService(em, suggestionRepo);
            workspaceMemberRepo.findActiveByWorkspace.mockResolvedValue([
                { user: { id: 'user-1' }, workspace: { slug: 'acme' } },
                { user: { id: 'user-2' }, workspace: { slug: 'acme' } },
            ]);

            const result = await service.detectAndUpsert({
                workspaceId: 'ws-1',
                customerId: 'cust-B',
                field: 'phone',
                value: '0901',
            });

            expect(result).toHaveLength(1);
            expect(em.persistAndFlush).toHaveBeenCalledTimes(1);
            // notifyOperators is fired-and-forgotten — let microtasks settle.
            await new Promise(setImmediate);
            expect(notificationService.create).toHaveBeenCalledTimes(2);
            const firstCall = notificationService.create.mock.calls[0][0];
            expect(firstCall.recipient).toBe('user-1');
            expect(firstCall.metadata.data.customerAId).toBe('cust-A');
            expect(firstCall.metadata.data.customerBId).toBe('cust-B');
            expect(firstCall.metadata.actionUrl).toBe(
                '/acme/customers/suggestions'
            );
            expect(firstCall.title).toBe('notification.mergeSuggestion.title');
            expect(firstCall.message).toBe(
                'notification.mergeSuggestion.message'
            );
            expect(firstCall.metadata.actionText).toBe(
                'notification.mergeSuggestion.actionText'
            );
        });

        it('excludes merged-away (mergedIntoCustomerId set) candidates via the EM filter', async () => {
            const em = makeEm();
            em.find.mockResolvedValue([]);
            const suggestionRepo = { findOneByPair: jest.fn() };
            const { service } = makeService(em, suggestionRepo);

            await service.detectAndUpsert({
                workspaceId: 'ws-1',
                customerId: 'cust-1',
                field: 'email',
                value: 'a@b.co',
            });

            const filter = em.find.mock.calls[0][1] as Where;
            expect(filter.mergedIntoCustomerId).toBeNull();
            expect(filter.deletedAt).toBeNull();
        });
    });

    describe('dismiss', () => {
        it('sets status=DISMISSED and resolvedAt, then persists', async () => {
            const em = makeEm();
            const sugg = {
                id: 'sugg-1',
                status: ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS.PENDING,
                resolvedAt: null,
            };
            em.findOne.mockResolvedValue(sugg);
            const { service } = makeService(em, {});

            const result = await service.dismiss('sugg-1', 'ws-1');

            expect(result.status).toBe(
                ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS.DISMISSED
            );
            expect(result.resolvedAt).toBeInstanceOf(Date);
            expect(em.persistAndFlush).toHaveBeenCalled();
        });

        it('throws BadRequestException when the suggestion is not PENDING', async () => {
            const em = makeEm();
            em.findOne.mockResolvedValue({
                id: 'sugg-1',
                status: ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS.DISMISSED,
            });
            const { service } = makeService(em, {});

            await expect(
                service.dismiss('sugg-1', 'ws-1')
            ).rejects.toBeInstanceOf(BadRequestException);
        });

        it('throws NotFoundException when the suggestion is missing', async () => {
            const em = makeEm();
            em.findOne.mockResolvedValue(null);
            const { service } = makeService(em, {});

            await expect(
                service.dismiss('sugg-nope', 'ws-1')
            ).rejects.toBeInstanceOf(NotFoundException);
        });
    });

    describe('confirmMerge', () => {
        // Build a transactional EM stub whose `find/findOne/persist/nativeUpdate`
        // are the same recorded mocks we can assert against. The service's outer
        // `em.transactional(async tem => …)` is invoked with this tem.
        function makeTransactionalEm() {
            const tem = {
                find: jest.fn(),
                findOne: jest.fn(),
                persist: jest.fn(),
                nativeUpdate: jest.fn().mockResolvedValue(0),
                flush: jest.fn().mockResolvedValue(undefined),
                getReference: jest.fn((_entity: any, id: string) => ({ id })),
            };
            const em = makeEm();
            em.transactional = jest.fn(async (cb: any) => cb(tem));
            return { em, tem };
        }

        const sugg = (overrides: any = {}) => ({
            id: 'sugg-1',
            status: ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS.PENDING,
            customerA: { id: 'cust-A' },
            customerB: { id: 'cust-B' },
            ...overrides,
        });

        it('throws BadRequestException when survivorId is neither customerA nor customerB', async () => {
            const { em, tem } = makeTransactionalEm();
            tem.findOne.mockResolvedValueOnce(sugg());
            const { service } = makeService(em, {});

            await expect(
                service.confirmMerge('sugg-1', 'ws-1', {
                    survivorId: 'cust-OTHER',
                })
            ).rejects.toBeInstanceOf(BadRequestException);
        });

        it('throws NotFoundException when the suggestion is missing', async () => {
            const { em, tem } = makeTransactionalEm();
            tem.findOne.mockResolvedValueOnce(null);
            const { service } = makeService(em, {});

            await expect(
                service.confirmMerge('sugg-1', 'ws-1', { survivorId: 'cust-A' })
            ).rejects.toBeInstanceOf(NotFoundException);
        });

        it('happy path: reparents ContactPoints, unions tag assignments, soft-deletes the loser with mergedIntoCustomerId, captures unmergeSnapshot, sets status=MERGED', async () => {
            const { em, tem } = makeTransactionalEm();
            const suggestion = sugg();
            const survivor = {
                id: 'cust-A',
                name: 'Survivor',
                phone: 's-phone',
                email: 's-email',
            };
            const loser = {
                id: 'cust-B',
                name: 'Loser',
                phone: 'l-phone',
                email: 'l-email',
            };

            // findOne order: suggestion, survivor, loser; later in the loop a
            // per-tag survivorHas lookup is needed.
            tem.findOne
                .mockResolvedValueOnce(suggestion) // suggestion
                .mockResolvedValueOnce(survivor) // survivor
                .mockResolvedValueOnce(loser) // loser
                .mockResolvedValueOnce(null); // survivorHas for tag

            // Loser tag assignments
            tem.find
                .mockResolvedValueOnce([{ id: 'assn-1', tag: { id: 'tag-1' } }]) // loserAssignments
                .mockResolvedValueOnce([{ id: 'cp-1' }, { id: 'cp-2' }]) // loserContactPoints
                .mockResolvedValueOnce([{ id: 'ord-1' }]) // loserOrders
                .mockResolvedValueOnce([
                    { id: 'fact-A', text: 'Thích ít đường', deleted: false },
                ]) // survivor's live facts
                .mockResolvedValueOnce([
                    { id: 'fact-1', text: 'Dị ứng tôm', deleted: false },
                    { id: 'fact-dup', text: 'thích  ít đường', deleted: false },
                    { id: 'fact-del', text: 'Uống trà', deleted: true },
                ]); // loserFacts

            const { service, customerMarketing } = makeService(em, {});

            const result = await service.confirmMerge('sugg-1', 'ws-1', {
                survivorId: 'cust-A',
            });

            expect(result).toEqual({
                survivorId: 'cust-A',
                loserId: 'cust-B',
            });
            // Marketing labels combine in the same transaction.
            expect(customerMarketing.mergeInto).toHaveBeenCalledWith(
                'cust-B',
                'cust-A',
                'ws-1',
                tem
            );

            // 1) ContactPoints reparented via nativeUpdate from loser -> survivor.
            const cpUpdate = tem.nativeUpdate.mock.calls.find(
                ([entity, where]: any) =>
                    where?.customer === 'cust-B' ||
                    entity?.name?.includes?.('ContactPoint')
            );
            expect(cpUpdate).toBeDefined();

            // 1b) The loser's orders move to the survivor and are remembered
            // for unmerge.
            const orderMove = tem.nativeUpdate.mock.calls.find(
                ([, where, patch]: any) =>
                    where?.id?.$in?.includes?.('ord-1') &&
                    patch?.customer?.id === 'cust-A'
            );
            expect(orderMove).toBeDefined();
            expect(refreshCycles).toHaveBeenCalledWith(['ord-1']);

            // 1c) The loser's remembered facts ("Ghi nhớ") move too.
            const factMove = tem.nativeUpdate.mock.calls.find(
                ([, where, patch]: any) =>
                    where?.id?.$in?.includes?.('fact-1') &&
                    patch?.customer?.id === 'cust-A'
            );
            expect(factMove).toBeDefined();

            // 2) A new survivor-side assignment is persisted for the loser's tag.
            const persistedAssignments = tem.persist.mock.calls.filter(
                ([arg]: any) =>
                    arg?.tag?.id === 'tag-1' && arg?.customer?.id === 'cust-A'
            );
            expect(persistedAssignments.length).toBeGreaterThan(0);

            // 3) Loser is soft-deleted with mergedIntoCustomerId = survivor.id.
            expect((loser as any).mergedIntoCustomerId).toBe('cust-A');
            expect((loser as any).deletedAt).toBeInstanceOf(Date);
            expect((loser as any).deleted).toBe(true);

            // 4) Suggestion updated.
            expect(suggestion.status).toBe(
                ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS.MERGED
            );
            expect((suggestion as any).mergedSurvivorId).toBe('cust-A');
            expect((suggestion as any).mergedLoserId).toBe('cust-B');
            expect((suggestion as any).unmergeSnapshot).toBeDefined();
            expect(
                (suggestion as any).unmergeSnapshot.loserContactPointIds
            ).toEqual(['cp-1', 'cp-2']);
            expect(
                (suggestion as any).unmergeSnapshot.loserTagAssignmentIds
            ).toEqual(['assn-1']);
            expect((suggestion as any).unmergeSnapshot.loserOrderIds).toEqual([
                'ord-1',
            ]);
            // A text the survivor already has stays on the loser; deleted
            // facts move so the classifier does not learn them again.
            expect((suggestion as any).unmergeSnapshot.loserFactIds).toEqual([
                'fact-1',
                'fact-del',
            ]);
            // The "Tạm hoãn" rows the merge put on the survivor, for unmerge.
            expect(
                (suggestion as any).unmergeSnapshot.createdReactionIds
            ).toEqual(['react-copy']);
            expect(
                (suggestion as any).unmergeSnapshot.replacedReactions
            ).toEqual([
                {
                    id: 'react-a',
                    until: '2026-12-01T00:00:00.000Z',
                    reason: 'x',
                },
            ]);
            expect((suggestion as any).unmergeSnapshot.loserFields.name).toBe(
                'Loser'
            );
            expect((suggestion as any).unmergeSnapshot.loserFields.phone).toBe(
                'l-phone'
            );

            // 5) Final flush.
            expect(tem.flush).toHaveBeenCalled();
        });

        it("applies field resolutions onto the survivor — choosing the A-side value lands as the survivor's value", async () => {
            const { em, tem } = makeTransactionalEm();
            const suggestion = sugg();
            // Survivor is A — choosing 'A' for `name` keeps the survivor's
            // value; choosing 'B' should replace it with the loser's value.
            const survivor = {
                id: 'cust-A',
                name: 'A-name',
                phone: 'A-phone',
                email: null,
            };
            const loser = {
                id: 'cust-B',
                name: 'B-name',
                phone: 'B-phone',
                email: 'B-email',
            };

            tem.findOne
                .mockResolvedValueOnce(suggestion)
                .mockResolvedValueOnce(survivor)
                .mockResolvedValueOnce(loser);

            tem.find.mockResolvedValueOnce([]); // no loser tags
            tem.find.mockResolvedValueOnce([]); // no contact points
            tem.find.mockResolvedValueOnce([]); // no orders
            tem.find.mockResolvedValueOnce([]); // survivor has no facts
            tem.find.mockResolvedValueOnce([]); // no remembered facts

            const { service } = makeService(em, {});

            await service.confirmMerge('sugg-1', 'ws-1', {
                survivorId: 'cust-A',
                fieldResolutions: {
                    name: 'B', // pick loser's value
                    phone: 'A', // keep survivor's value
                    email: 'B', // pick loser's value
                },
            });

            expect((survivor as any).name).toBe('B-name');
            expect((survivor as any).phone).toBe('A-phone');
            expect((survivor as any).email).toBe('B-email');
        });

        it('moves no live fact onto a survivor that already holds the most facts', async () => {
            const { em, tem } = makeTransactionalEm();
            const suggestion = sugg();
            tem.findOne
                .mockResolvedValueOnce(suggestion)
                .mockResolvedValueOnce({ id: 'cust-A', name: 'A' })
                .mockResolvedValueOnce({ id: 'cust-B', name: 'B' });
            tem.find.mockResolvedValueOnce([]); // no loser tags
            tem.find.mockResolvedValueOnce([]); // no contact points
            tem.find.mockResolvedValueOnce([]); // no orders
            tem.find.mockResolvedValueOnce(
                Array.from({ length: CUSTOMER_FACT_MAX }, (_, i) => ({
                    id: `s-${i}`,
                    text: `Điều ${i}`,
                    deleted: false,
                }))
            ); // survivor is full
            tem.find.mockResolvedValueOnce([
                { id: 'fact-1', text: 'Dị ứng tôm', deleted: false },
            ]);

            const { service } = makeService(em, {});
            await service.confirmMerge('sugg-1', 'ws-1', {
                survivorId: 'cust-A',
            });

            expect((suggestion as any).unmergeSnapshot.loserFactIds).toEqual(
                []
            );
        });

        it('keeps both notes when notes is BOTH, the survivor first, and snapshots the survivor fields', async () => {
            const { em, tem } = makeTransactionalEm();
            const suggestion = sugg();
            const survivor = {
                id: 'cust-B',
                name: 'B-name',
                notes: 'Hay hỏi size',
            };
            const loser = {
                id: 'cust-A',
                name: 'A-name',
                notes: 'Giao giờ hành chính',
            };
            tem.findOne
                .mockResolvedValueOnce(suggestion)
                .mockResolvedValueOnce(survivor)
                .mockResolvedValueOnce(loser);
            tem.find.mockResolvedValue([]);
            const { service } = makeService(em, {});

            await service.confirmMerge('sugg-1', 'ws-1', {
                survivorId: 'cust-B',
                fieldResolutions: { name: 'A', notes: 'BOTH' },
            });

            expect((survivor as any).notes).toBe(
                'Hay hỏi size\n\nGiao giờ hành chính'
            );
            expect((survivor as any).name).toBe('A-name');
            expect((suggestion as any).unmergeSnapshot.survivorFields).toEqual(
                expect.objectContaining({
                    name: 'B-name',
                    notes: 'Hay hỏi size',
                })
            );
        });

        it('BOTH with one empty note keeps the other one alone', async () => {
            const { em, tem } = makeTransactionalEm();
            const survivor = { id: 'cust-A', notes: null };
            const loser = { id: 'cust-B', notes: 'Khách sỉ' };
            tem.findOne
                .mockResolvedValueOnce(sugg())
                .mockResolvedValueOnce(survivor)
                .mockResolvedValueOnce(loser);
            tem.find.mockResolvedValue([]);
            const { service } = makeService(em, {});

            await service.confirmMerge('sugg-1', 'ws-1', {
                survivorId: 'cust-A',
                fieldResolutions: { notes: 'BOTH' },
            });

            expect((survivor as any).notes).toBe('Khách sỉ');
        });
    });

    describe('unmerge', () => {
        function makeTransactionalEm() {
            const tem = {
                find: jest.fn(),
                findOne: jest.fn(),
                persist: jest.fn(),
                nativeUpdate: jest.fn().mockResolvedValue(0),
                flush: jest.fn().mockResolvedValue(undefined),
                getReference: jest.fn((_entity: any, id: string) => ({ id })),
            };
            const em = makeEm();
            em.transactional = jest.fn(async (cb: any) => cb(tem));
            return { em, tem };
        }

        it('restores loser fields + ContactPoints + tag assignments from the snapshot and flips the suggestion to DISMISSED', async () => {
            const { em, tem } = makeTransactionalEm();
            const suggestion = {
                id: 'sugg-1',
                status: ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS.MERGED,
                mergedSurvivorId: 'cust-A',
                mergedLoserId: 'cust-B',
                unmergeSnapshot: {
                    loserContactPointIds: ['cp-1'],
                    loserOrderIds: ['ord-1'],
                    loserFactIds: ['fact-1'],
                    loserTagAssignmentIds: ['assn-1'],
                    createdReactionIds: ['react-copy'],
                    loserFields: {
                        name: 'Loser was here',
                        phone: 'l-phone',
                        email: null,
                    },
                },
            };
            const loser = {
                id: 'cust-B',
                name: 'should be overwritten',
                phone: 'should be overwritten',
                mergedIntoCustomerId: 'cust-A',
                deletedAt: new Date(),
                deleted: true,
            };
            tem.findOne
                .mockResolvedValueOnce(suggestion) // suggestion
                .mockResolvedValueOnce(loser); // loser
            const { service, customerMarketing } = makeService(em, {});

            await service.unmerge('cust-A', 'ws-1');

            // The survivor's merged "Tạm hoãn" rows are undone.
            expect(
                customerMarketing.revertMergedReactions
            ).toHaveBeenCalledWith(
                expect.objectContaining({ createdReactionIds: ['react-copy'] }),
                tem
            );

            // Loser restored
            expect((loser as any).mergedIntoCustomerId).toBeNull();
            expect((loser as any).deletedAt).toBeNull();
            expect((loser as any).deleted).toBe(false);
            expect((loser as any).name).toBe('Loser was here');
            expect((loser as any).phone).toBe('l-phone');

            // ContactPoints reparented BACK to loser
            const cpReparent = tem.nativeUpdate.mock.calls.find(
                ([, where, patch]: any) =>
                    where?.id?.$in?.includes?.('cp-1') &&
                    patch?.customer?.id === 'cust-B'
            );
            expect(cpReparent).toBeDefined();

            // Orders moved BACK to loser
            const orderReparent = tem.nativeUpdate.mock.calls.find(
                ([, where, patch]: any) =>
                    where?.id?.$in?.includes?.('ord-1') &&
                    patch?.customer?.id === 'cust-B'
            );
            expect(orderReparent).toBeDefined();
            expect(refreshCycles).toHaveBeenCalledWith(['ord-1']);

            // Remembered facts moved BACK to loser
            const factReparent = tem.nativeUpdate.mock.calls.find(
                ([, where, patch]: any) =>
                    where?.id?.$in?.includes?.('fact-1') &&
                    patch?.customer?.id === 'cust-B'
            );
            expect(factReparent).toBeDefined();

            // Tag assignments un-soft-deleted
            const tagRestore = tem.nativeUpdate.mock.calls.find(
                ([, where, patch]: any) =>
                    where?.id?.$in?.includes?.('assn-1') &&
                    patch?.deletedAt === null
            );
            expect(tagRestore).toBeDefined();

            // Suggestion flipped to DISMISSED, NOT back to PENDING.
            expect(suggestion.status).toBe(
                ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS.DISMISSED
            );
            expect((suggestion as any).resolvedAt).toBeInstanceOf(Date);
        });

        it('restores the survivor fields the merge overwrote', async () => {
            const { em, tem } = makeTransactionalEm();
            const suggestion = {
                id: 'sugg-1',
                status: ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS.MERGED,
                mergedSurvivorId: 'cust-A',
                mergedLoserId: 'cust-B',
                unmergeSnapshot: {
                    loserFields: { name: 'B-name' },
                    survivorFields: { name: 'A-name', notes: 'A-note' },
                },
            };
            const loser = { id: 'cust-B' };
            const survivor = {
                id: 'cust-A',
                name: 'B-name',
                notes: 'A-note\n\nB-note',
            };
            tem.findOne
                .mockResolvedValueOnce(suggestion)
                .mockResolvedValueOnce(loser)
                .mockResolvedValueOnce(survivor);
            const { service } = makeService(em, {});

            await service.unmerge('cust-A', 'ws-1');

            expect(survivor.name).toBe('A-name');
            expect(survivor.notes).toBe('A-note');
            expect(tem.persist).toHaveBeenCalledWith(survivor);
        });

        it('throws NotFoundException when there is no merged suggestion involving this customer', async () => {
            const { em, tem } = makeTransactionalEm();
            tem.findOne.mockResolvedValueOnce(null);
            const { service } = makeService(em, {});

            await expect(
                service.unmerge('cust-X', 'ws-1')
            ).rejects.toBeInstanceOf(NotFoundException);
        });
    });
    describe('listByWorkspace', () => {
        it('narrows to the pairs of one customer when customerId is given', async () => {
            const em = makeEm();
            em.find.mockResolvedValue([]);
            em.count.mockResolvedValue(0);
            const { service } = makeService(em, {});

            await service.listByWorkspace('ws-1', { customerId: 'cust-A' });

            const where = em.find.mock.calls[0][1] as Where;
            expect(where.$or).toEqual([
                { customerA: 'cust-A' },
                { customerB: 'cust-A' },
            ]);
            expect(em.count.mock.calls[0][1]).toBe(where);
        });
    });

    describe('mapList', () => {
        const at = (iso: string) => new Date(iso);
        const pair = (a: any, b: any) =>
            ({
                id: 'sugg-1',
                status: ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS.PENDING,
                matchField: 'phone',
                matchValue: '0912055731',
                customerA: a,
                customerB: b,
                createdAt: at('2026-11-29T00:00:00Z'),
            }) as any;

        function deps() {
            return {
                conversationRepo: {
                    summarizeByCustomerIds: jest.fn().mockResolvedValue([
                        {
                            customerId: 'cust-A',
                            conversationCount: 1,
                            channels: ['ZALO_OA'],
                            lastMessageAt: at('2026-11-29T07:30:00Z'),
                        },
                        {
                            customerId: 'cust-B',
                            conversationCount: 3,
                            channels: ['FACEBOOK_PAGE'],
                            lastMessageAt: null,
                        },
                    ]),
                },
                orderRepo: {
                    summarizeByCustomerIds: jest.fn().mockResolvedValue(
                        new Map([
                            [
                                'cust-B',
                                {
                                    confirmedOrders: 2,
                                    totalSpent: 780000,
                                    lastOrderedAt: null,
                                },
                            ],
                        ])
                    ),
                },
                tagAssignmentRepo: {
                    findTagIdsByCustomerIds: jest
                        .fn()
                        .mockResolvedValue(new Map([['cust-A', ['tag-1']]])),
                },
                customerMarketing: {
                    summarize: jest
                        .fn()
                        .mockResolvedValue(
                            new Map([['cust-A', { permission: 'STOPPED' }]])
                        ),
                },
            };
        }

        it('adds conversations, channels, orders, tags and marketing to each side', async () => {
            const d = deps();
            const { service } = makeService(makeEm(), {}, d);

            const [dto] = await service.mapList(
                [
                    pair(
                        {
                            id: 'cust-A',
                            name: 'Hà',
                            createdAt: at('2026-11-01T00:00:00Z'),
                        },
                        {
                            id: 'cust-B',
                            name: 'Thu Hà',
                            createdAt: at('2026-11-20T00:00:00Z'),
                        }
                    ),
                ],
                'ws-1'
            );

            expect(
                d.conversationRepo.summarizeByCustomerIds
            ).toHaveBeenCalledWith(['cust-A', 'cust-B'], 'ws-1');
            expect(dto.customerA).toEqual(
                expect.objectContaining({
                    name: 'Hà',
                    conversationCount: 1,
                    channels: ['ZALO_OA'],
                    lastMessageAt: at('2026-11-29T07:30:00Z'),
                    orderCount: 0,
                    orderTotal: 0,
                    tagIds: ['tag-1'],
                    marketing: expect.objectContaining({
                        permission: 'STOPPED',
                    }),
                })
            );
            expect(dto.customerB).toEqual(
                expect.objectContaining({
                    conversationCount: 3,
                    orderCount: 2,
                    orderTotal: 780000,
                    tagIds: [],
                })
            );
            // B has more conversations, so B is the profile to keep.
            expect(dto.suggestedSurvivorId).toBe('cust-B');
        });

        it('keeps the older profile when the history is the same size', async () => {
            const d = deps();
            d.conversationRepo.summarizeByCustomerIds.mockResolvedValue([]);
            d.orderRepo.summarizeByCustomerIds.mockResolvedValue(new Map());
            const { service } = makeService(makeEm(), {}, d);

            const [dto] = await service.mapList(
                [
                    pair(
                        { id: 'cust-A', createdAt: at('2026-11-20T00:00:00Z') },
                        { id: 'cust-B', createdAt: at('2026-11-01T00:00:00Z') }
                    ),
                ],
                'ws-1'
            );

            expect(dto.suggestedSurvivorId).toBe('cust-B');
            expect(dto.customerA.conversationCount).toBe(0);
        });
    });
});
