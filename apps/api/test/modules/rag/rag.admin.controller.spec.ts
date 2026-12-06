import { RAGAdminController } from '@app/modules/rag/controllers/rag.admin.controller';

describe('RAGAdminController list', () => {
    const ragService = {
        findAllWithJoined: jest.fn().mockResolvedValue([{ id: 'r1' }]),
        getTotal: jest.fn().mockResolvedValue(1),
        mapGet: jest.fn((rag: any) => rag),
    };
    const controller = new RAGAdminController(
        ragService as any,
        {} as any,
        { totalPage: jest.fn().mockReturnValue(1) } as any,
        {} as any,
        {} as any
    );

    // Without the relations the admin list has no file name, chatbot or
    // workspace to show, only bare ids.
    it('populates the file, chatbot and workspace of each entry', async () => {
        await controller.findAll(
            { _search: {}, _limit: 20, _offset: 0, _order: {} } as any,
            undefined,
            { workspace: 'w1' },
            undefined
        );

        expect(ragService.findAllWithJoined).toHaveBeenCalledWith(
            { deletedAt: null, workspace: 'w1' },
            expect.objectContaining({
                populate: ['attachment', 'chatbot', 'workspace'],
            })
        );
    });
});

describe('RAGAdminController batchDelete', () => {
    const rag = {
        id: 'r1',
        status: 'DONE',
        workspace: 'w1',
        chatbot: 'c1',
        attachment: { key: 'rag/w1/file.pdf', bucket: 'private' },
    };
    const ragService = {
        findOneById: jest.fn(async (id: string) => (id === 'r1' ? rag : null)),
        delete: jest.fn(),
        joinAttachment: jest.fn(async (r: any) => r),
    };
    const awsS3Service = {
        deleteItem: jest.fn(),
        getAccessByBucket: jest.fn(() => 'PRIVATE'),
    };
    const activityService = { createByUser: jest.fn() };
    const session = {
        begin: jest.fn(),
        commit: jest.fn(),
        rollback: jest.fn(),
    };
    const controller = new RAGAdminController(
        ragService as any,
        awsS3Service as any,
        {} as any,
        activityService as any,
        { fork: () => session } as any
    );

    it('deletes each entry and its file, reporting unknown ids', async () => {
        const res = await controller.batchDelete({ ids: ['r1', 'r9'] }, {
            id: 'admin-1',
        } as any);

        expect(ragService.delete).toHaveBeenCalledWith([{ rag }], {
            em: session,
        });
        expect(awsS3Service.deleteItem).toHaveBeenCalledWith(
            'rag/w1/file.pdf',
            { access: 'PRIVATE' }
        );
        expect(activityService.createByUser).toHaveBeenCalledTimes(1);
        expect(session.commit).toHaveBeenCalledTimes(1);
        expect(res.data).toEqual({
            succeeded: ['r1'],
            failed: [{ id: 'r9', reason: 'rag.error.notFound' }],
        });
    });
});
