import { Logger } from '@nestjs/common';
import type { EntityManager } from '@mikro-orm/postgresql';
import { ENUM_KNOWLEDGE_BASE_ITEM_STATUS } from '@app/modules/knowledge-base/enums/knowledge-base-item-status.enum';
import { ENUM_KNOWLEDGE_BASE_ITEM_TYPE } from '@app/modules/knowledge-base/enums/knowledge-base-item-type.enum';
import { KnowledgeItemService } from '@app/modules/knowledge-base/services/knowledge-item.service';

describe('KnowledgeItemService.updateStatus', () => {
    const findOneOrFail = jest.fn();
    const persistAndFlush = jest.fn().mockResolvedValue(undefined);
    // updateStatus only touches the EntityManager; the remaining
    // collaborators are never reached in these tests.
    const em = {
        findOneOrFail,
        persistAndFlush,
    } as unknown as EntityManager;
    type Ctor = ConstructorParameters<typeof KnowledgeItemService>;
    const service = new KnowledgeItemService(
        em,
        undefined as unknown as Ctor[1],
        undefined as unknown as Ctor[2],
        undefined as unknown as Ctor[3],
        undefined as unknown as Ctor[4],
        undefined as unknown as Ctor[5],
        undefined as unknown as Ctor[6],
        undefined as unknown as Ctor[7]
    );
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('clears a stale failure message when reprocessing starts (#440)', async () => {
        const item = {
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.FAILED,
            errorMessage: 'connect ECONNREFUSED 0.0.0.0:8000',
        };
        findOneOrFail.mockResolvedValue(item);

        await service.updateStatus('item-1', {
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.PROCESSING,
        });

        expect(item.errorMessage).toBeNull();
        expect(persistAndFlush).toHaveBeenCalledWith(item);
    });

    it('clears a stale failure message on success (#440)', async () => {
        const item = {
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.FAILED,
            errorMessage: 'connect ECONNREFUSED 0.0.0.0:8000',
        };
        findOneOrFail.mockResolvedValue(item);

        await service.updateStatus('item-1', {
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED,
        });

        expect(item.errorMessage).toBeNull();
    });

    it('keeps the failure message when marking FAILED', async () => {
        const item = {
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.PROCESSING,
            errorMessage: null,
        };
        findOneOrFail.mockResolvedValue(item);

        await service.updateStatus('item-1', {
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.FAILED,
            errorMessage: 'AI unavailable',
        });

        expect(item.errorMessage).toBe('AI unavailable');
    });
});

describe('KnowledgeItemService.softDelete', () => {
    const item = { id: 'item-1' };
    const flush = jest.fn().mockResolvedValue(undefined);
    const em = {
        findOneOrFail: jest.fn().mockResolvedValue(item),
        getReference: jest.fn((_: string, id: string) => ({ id })),
        persist: jest.fn(() => ({ flush })),
    } as unknown as EntityManager;
    const ragSyncService = { deleteByItem: jest.fn() };
    type Ctor = ConstructorParameters<typeof KnowledgeItemService>;
    const service = new KnowledgeItemService(
        em,
        undefined as unknown as Ctor[1],
        undefined as unknown as Ctor[2],
        undefined as unknown as Ctor[3],
        undefined as unknown as Ctor[4],
        undefined as unknown as Ctor[5],
        ragSyncService as unknown as Ctor[6],
        undefined as unknown as Ctor[7]
    );

    // The RAG cleanup is best-effort and not awaited. Left unhandled, its
    // rejection (e.g. Cloud Tasks unreachable) exits the API process.
    it('deletes the item when the RAG cleanup cannot be queued, and logs it', async () => {
        const warn = jest
            .spyOn(Logger.prototype, 'warn')
            .mockImplementation(() => undefined);
        ragSyncService.deleteByItem.mockRejectedValue(
            new Error('Could not load the default credentials.')
        );

        await expect(
            service.softDelete('item-1', { actionBy: 'user-1' })
        ).resolves.toBeUndefined();
        await new Promise(resolve => setImmediate(resolve));

        expect(flush).toHaveBeenCalled();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('item-1'));
        warn.mockRestore();
    });
});

describe('KnowledgeItemService.addTags', () => {
    it('adds each tag through findOneOrCreate and leaves existing tags alone', async () => {
        const item = { id: 'item-1' } as any;
        const em = {
            findOneOrFail: jest.fn().mockResolvedValue(item),
            getReference: jest.fn(() => 'user-ref'),
            persist: jest.fn(() => ({ flush: jest.fn() })),
        } as unknown as EntityManager;
        const tagService = { findOneOrCreate: jest.fn() };
        type Ctor = ConstructorParameters<typeof KnowledgeItemService>;
        const service = new KnowledgeItemService(
            em,
            undefined as unknown as Ctor[1],
            undefined as unknown as Ctor[2],
            undefined as unknown as Ctor[3],
            tagService as unknown as Ctor[4],
            undefined as unknown as Ctor[5],
            undefined as unknown as Ctor[6],
            undefined as unknown as Ctor[7]
        );

        await service.addTags('item-1', ['FAQ', 'menu'], {
            em,
            actionBy: 'user-1',
        });

        expect(tagService.findOneOrCreate).toHaveBeenCalledTimes(2);
        expect(tagService.findOneOrCreate).toHaveBeenCalledWith(
            { knowledgeItem: 'item-1', tag: 'menu' },
            { em }
        );
        expect(item.updatedBy).toBe('user-ref');
    });
});

describe('KnowledgeItemService.resolveBatchTarget', () => {
    type Ctor = ConstructorParameters<typeof KnowledgeItemService>;
    const build = (items: { id: string }[]) => {
        const repository = { find: jest.fn().mockResolvedValue(items) };
        const service = new KnowledgeItemService(
            {} as any,
            repository as unknown as Ctor[1],
            undefined as unknown as Ctor[2],
            undefined as unknown as Ctor[3],
            undefined as unknown as Ctor[4],
            undefined as unknown as Ctor[5],
            undefined as unknown as Ctor[6],
            undefined as unknown as Ctor[7]
        );
        return { service, repository };
    };

    it('passes listed ids through untouched', async () => {
        const { service, repository } = build([]);

        await expect(
            service.resolveBatchTarget('w', { ids: ['a'] })
        ).resolves.toEqual({ ids: ['a'], truncated: false });
        expect(repository.find).not.toHaveBeenCalled();
    });

    it('looks the filter up inside the workspace and knowledge base', async () => {
        const { service, repository } = build([{ id: 'a' }, { id: 'b' }]);

        const result = await service.resolveBatchTarget('w', {
            knowledgeBaseId: 'kb',
            filter: { tags: ['menu'], search: 'pho' },
        });

        expect(result).toEqual({ ids: ['a', 'b'], truncated: false });
        const where = repository.find.mock.calls[0][0];
        expect(where.knowledgeBase).toEqual({ id: 'kb', workspace: 'w' });
        expect(where.tags).toEqual({ tag: { $in: ['menu'] } });
        expect(where.title).toBeDefined();
    });

    it('cuts the result at the cap and says it was truncated', async () => {
        const items = Array.from({ length: 2001 }, (_, i) => ({ id: `${i}` }));
        const { service } = build(items);

        const result = await service.resolveBatchTarget('w', {
            knowledgeBaseId: 'kb',
            filter: {},
        });

        expect(result.ids).toHaveLength(2000);
        expect(result.truncated).toBe(true);
    });

    it('rejects ids together with a filter, or a filter without a knowledge base', async () => {
        const { service } = build([]);

        await expect(
            service.resolveBatchTarget('w', {
                ids: ['a'],
                knowledgeBaseId: 'kb',
                filter: {},
            })
        ).rejects.toThrow();
        await expect(
            service.resolveBatchTarget('w', { filter: {} })
        ).rejects.toThrow();
    });
});

// Text and website items count toward the plan's knowledge storage, like
// files, so they are checked before they are saved.
describe('KnowledgeItemService storage limit', () => {
    const refusal = new Error('storage full');
    const storageQuota = { assertCanSaveContent: jest.fn() };
    const flush = jest.fn().mockResolvedValue(undefined);
    const tx = {
        getReference: jest.fn((_entity, id) => ({ id })),
        persist: jest.fn(() => ({ flush })),
        flush,
        findOneOrFail: jest.fn(),
    };
    const em = {
        transactional: jest.fn(callback => callback(tx)),
    } as unknown as EntityManager;
    type Ctor = ConstructorParameters<typeof KnowledgeItemService>;
    const service = new KnowledgeItemService(
        em,
        undefined as unknown as Ctor[1],
        undefined as unknown as Ctor[2],
        undefined as unknown as Ctor[3],
        undefined as unknown as Ctor[4],
        undefined as unknown as Ctor[5],
        undefined as unknown as Ctor[6],
        storageQuota as unknown as Ctor[7]
    );

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('refuses a text item that would pass the limit, saving nothing', async () => {
        storageQuota.assertCanSaveContent.mockRejectedValue(refusal);

        await expect(
            service.create({
                knowledgeBase: 'kb-1',
                workspace: 'ws-1',
                type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.TEXT,
                title: 'Giờ mở cửa',
                content: '8h đến 22h',
            })
        ).rejects.toBe(refusal);
        expect(storageQuota.assertCanSaveContent).toHaveBeenCalledWith(
            'ws-1',
            ENUM_KNOWLEDGE_BASE_ITEM_TYPE.TEXT,
            '8h đến 22h'
        );
        expect(tx.persist).not.toHaveBeenCalled();
    });

    it('checks an edited text against the text it replaces', async () => {
        storageQuota.assertCanSaveContent.mockRejectedValue(refusal);
        tx.findOneOrFail.mockResolvedValue({
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.TEXT,
            content: 'old',
            knowledgeBase: { workspace: { id: 'ws-1' } },
        });

        await expect(
            service.update('item-1', { content: 'a much longer text' })
        ).rejects.toBe(refusal);
        expect(storageQuota.assertCanSaveContent).toHaveBeenCalledWith(
            'ws-1',
            ENUM_KNOWLEDGE_BASE_ITEM_TYPE.TEXT,
            'a much longer text',
            'old'
        );
        expect(tx.persist).not.toHaveBeenCalled();
    });

    it('does not check an edit that leaves the content alone', async () => {
        tx.findOneOrFail.mockResolvedValue({
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.TEXT,
            content: 'old',
            knowledgeBase: { workspace: { id: 'ws-1' } },
        });

        await service.update('item-1', { title: 'New title' });

        expect(storageQuota.assertCanSaveContent).not.toHaveBeenCalled();
    });
});

describe('KnowledgeItemService.mapList', () => {
    type Ctor = ConstructorParameters<typeof KnowledgeItemService>;
    // mapList touches no collaborator.
    const service = new KnowledgeItemService(
        undefined as unknown as Ctor[0],
        undefined as unknown as Ctor[1],
        undefined as unknown as Ctor[2],
        undefined as unknown as Ctor[3],
        undefined as unknown as Ctor[4],
        undefined as unknown as Ctor[5],
        undefined as unknown as Ctor[6],
        undefined as unknown as Ctor[7]
    );
    // SAFETY: mapGet reads only id, title and tagArray from these.
    const items = [
        { id: 'item-a', title: 'A', tagArray: [] },
        { id: 'item-b', title: 'B', tagArray: [] },
    ] as unknown as Parameters<KnowledgeItemService['mapList']>[0];

    it('adds how many agents use each item, 0 for none', () => {
        const result = service.mapList(items, new Map([['item-a', 2]]));

        expect(result.map(item => item.chatbotCount)).toEqual([2, 0]);
    });

    it('leaves the count out when it was not loaded', () => {
        expect(service.mapList(items)[0].chatbotCount).toBeUndefined();
    });
});

describe('KnowledgeItemService send switch', () => {
    const flush = jest.fn().mockResolvedValue(undefined);
    const tx = {
        persist: jest.fn(() => ({ flush })),
        flush,
        findOneOrFail: jest.fn(),
    };
    const em = {
        transactional: jest.fn(callback => callback(tx)),
    } as unknown as EntityManager;
    const enqueue = jest.fn().mockResolvedValue(undefined);
    type Ctor = ConstructorParameters<typeof KnowledgeItemService>;
    const service = new KnowledgeItemService(
        em,
        undefined as unknown as Ctor[1],
        undefined as unknown as Ctor[2],
        undefined as unknown as Ctor[3],
        undefined as unknown as Ctor[4],
        { enqueue } as unknown as Ctor[5],
        undefined as unknown as Ctor[6],
        undefined as unknown as Ctor[7]
    );
    const pdfItem = (metadata: Record<string, unknown> = {}) => ({
        id: 'item-1',
        type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.FILE,
        status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED,
        attachment: { mime: 'application/pdf' },
        metadata: { fileName: 'menu.pdf', ...metadata } as Record<
            string,
            unknown
        >,
        knowledgeBase: { workspace: { id: 'ws-1' } },
    });

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('turns sending on and processes the PDF again', async () => {
        const item = pdfItem();
        tx.findOneOrFail.mockResolvedValue(item);

        await service.update('item-1', { sendable: true });

        expect(item.metadata).toEqual({ fileName: 'menu.pdf', sendable: true });
        expect(item.status).toBe(ENUM_KNOWLEDGE_BASE_ITEM_STATUS.READY);
        expect(enqueue).toHaveBeenCalledWith('item-1');
    });

    it('turns sending off and processes it again, keeping the copy for cleanup', async () => {
        const item = pdfItem({ sendable: true, sendKey: 'k', sendUrl: 'u' });
        tx.findOneOrFail.mockResolvedValue(item);

        await service.update('item-1', { sendable: false });

        expect(item.metadata).toEqual(
            expect.objectContaining({ sendable: false, sendKey: 'k' })
        );
        expect(enqueue).toHaveBeenCalledWith('item-1');
    });

    it('does nothing when the switch does not change', async () => {
        const item = pdfItem({ sendable: true });
        tx.findOneOrFail.mockResolvedValue(item);

        await service.update('item-1', { sendable: true });

        expect(item.status).toBe(ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED);
        expect(enqueue).not.toHaveBeenCalled();
    });

    it('refuses the switch while the file is being processed', async () => {
        const item = {
            ...pdfItem({ sendable: true }),
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.PROCESSING,
        };
        tx.findOneOrFail.mockResolvedValue(item);

        await expect(
            service.update('item-1', { sendable: false })
        ).rejects.toMatchObject({
            response: { message: 'knowledgeItem.error.processing' },
        });
        expect(item.metadata.sendable).toBe(true);
        expect(enqueue).not.toHaveBeenCalled();
    });

    it('keeps the send fields out of a plain metadata edit', async () => {
        const item = {
            ...pdfItem({ sendKey: 'k' }),
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.TEXT,
        };
        tx.findOneOrFail.mockResolvedValue(item);

        await expect(
            service.update('item-1', {
                metadata: { sendable: true, sendKey: 'x' },
                sendable: true,
            })
        ).rejects.toMatchObject({
            response: { message: 'knowledgeItem.error.sendFileOnly' },
        });
    });

    it('ignores send fields passed inside metadata', async () => {
        const item = pdfItem({ sendKey: 'k' });
        tx.findOneOrFail.mockResolvedValue(item);

        await service.update('item-1', {
            metadata: { fileName: 'menu.pdf', sendable: true, sendKey: 'x' },
        });

        expect(item.metadata).toEqual({ fileName: 'menu.pdf', sendKey: 'k' });
        expect(enqueue).not.toHaveBeenCalled();
    });

    it('lets any File be sent, a DOCX included', async () => {
        const item = {
            ...pdfItem(),
            attachment: {
                mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            },
        };
        tx.findOneOrFail.mockResolvedValue(item);

        await service.update('item-1', { sendable: true });

        expect(item.metadata.sendable).toBe(true);
        expect(enqueue).toHaveBeenCalledWith('item-1');
    });

    it('sends an image until the owner turns it off', async () => {
        const image = () => ({
            ...pdfItem(),
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.MEDIA,
            attachment: { mime: 'image/png' },
        });
        const sent = image();
        tx.findOneOrFail.mockResolvedValue(sent);
        await service.update('item-1', { sendable: true });
        expect(enqueue).not.toHaveBeenCalled();

        const item = image();
        tx.findOneOrFail.mockResolvedValue(item);
        await service.update('item-1', { sendable: false });

        expect(item.metadata.sendable).toBe(false);
        expect(enqueue).toHaveBeenCalledWith('item-1');
    });
});
