import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { MarketingPostWorkspaceController } from 'src/modules/marketing/controllers/marketing-post.workspace.controller';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';

// The Bài đăng calendar asks for one week or month at a time by scheduledAt.
describe('MarketingPostWorkspaceController list', () => {
    const postService = {
        findAll: jest.fn().mockResolvedValue([]),
        getTotal: jest.fn().mockResolvedValue(0),
        mapList: jest.fn().mockReturnValue([]),
    };
    const paginationService = { totalPage: jest.fn().mockReturnValue(0) };
    const controller = new MarketingPostWorkspaceController(
        postService as any,
        {} as any,
        paginationService as any,
        {} as any,
        {} as any,
        {} as any
    );
    const workspace = { id: 'ws1' } as WorkspaceEntity;
    const paging = { _search: {}, _limit: 100, _offset: 0, _order: {} };

    beforeEach(() => jest.clearAllMocks());

    it('reads a scheduledAt range from the query', () => {
        const args = Reflect.getMetadata(
            ROUTE_ARGS_METADATA,
            MarketingPostWorkspaceController,
            'list'
        );
        const queryFields = Object.values(args).map((arg: any) => arg.data);
        expect(queryFields).toContain('scheduledAt');
    });

    it('filters the list and its total by the range', async () => {
        const range = {
            scheduledAt: {
                $gte: new Date('2026-12-13T00:00:00Z'),
                $lte: new Date('2026-12-20T23:59:59Z'),
            },
        };
        await controller.list(
            workspace,
            paging as any,
            { status: { $in: ['SCHEDULED'] } },
            range
        );
        const find = { status: { $in: ['SCHEDULED'] }, ...range };
        expect(postService.findAll).toHaveBeenCalledWith(
            'ws1',
            find,
            expect.anything()
        );
        expect(postService.getTotal).toHaveBeenCalledWith('ws1', find);
    });
});
