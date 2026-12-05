import { PaginationListDto } from 'src/common/pagination/dtos/pagination.list.dto';
import { PaginationService } from 'src/common/pagination/services/pagination.service';
import { ActivityWorkspaceController } from 'src/modules/activity/controllers/activity.workspace.controller';
import { ActivityService } from 'src/modules/activity/services/activity.service';
import { UserEntity } from 'src/modules/user/repository/entities/user.entity';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';

describe('ActivityWorkspaceController', () => {
    const activityService = {
        findAll: jest.fn(),
        findAllByUser: jest.fn(),
        getTotal: jest.fn(),
        getTotalByUser: jest.fn(),
        mapList: jest.fn(),
    };
    const paginationService = { totalPage: jest.fn().mockReturnValue(1) };
    const controller = new ActivityWorkspaceController(
        paginationService as unknown as PaginationService,
        activityService as unknown as ActivityService
    );

    const query = { _limit: 10, _offset: 0, _order: { createdAt: 'desc' } };
    const owner = { id: 'u-owner' };
    const workspace = { id: 'w1', owner };

    beforeEach(() => {
        jest.clearAllMocks();
        activityService.findAll.mockResolvedValue([]);
        activityService.findAllByUser.mockResolvedValue([]);
        activityService.getTotal.mockResolvedValue(0);
        activityService.getTotalByUser.mockResolvedValue(0);
        activityService.mapList.mockReturnValue([]);
    });

    it('spreads the by filter instead of nesting it under `by`', async () => {
        await controller.list(
            owner as unknown as UserEntity,
            query as unknown as PaginationListDto,
            workspace as unknown as WorkspaceEntity,
            undefined,
            undefined,
            undefined,
            { by: { $eq: 'u1' } }
        );

        const expected = { by: { $eq: 'u1' }, workspace: 'w1' };
        expect(activityService.findAll).toHaveBeenCalledWith(expected, {
            paging: { limit: 10, offset: 0 },
            order: { createdAt: 'desc' },
        });
        expect(activityService.getTotal).toHaveBeenCalledWith(expected);
    });

    it('spreads the user filter instead of nesting it under `user`', async () => {
        await controller.list(
            owner as unknown as UserEntity,
            query as unknown as PaginationListDto,
            workspace as unknown as WorkspaceEntity,
            undefined,
            undefined,
            { user: { $eq: 'u1' } }
        );

        expect(activityService.findAll).toHaveBeenCalledWith(
            { user: { $eq: 'u1' }, workspace: 'w1' },
            expect.anything()
        );
    });

    it("scopes a member to their own activity even when they pass `user`", async () => {
        await controller.list(
            { id: 'u-member' } as unknown as UserEntity,
            query as unknown as PaginationListDto,
            workspace as unknown as WorkspaceEntity,
            undefined,
            undefined,
            { user: { $eq: 'u-other' } },
            { by: { $eq: 'u1' } }
        );

        expect(activityService.findAllByUser).toHaveBeenCalledWith(
            'u-member',
            {
                user: { $eq: 'u-other' },
                by: { $eq: 'u1' },
                workspace: 'w1',
            },
            expect.anything()
        );
        expect(activityService.findAll).not.toHaveBeenCalled();
    });
});
