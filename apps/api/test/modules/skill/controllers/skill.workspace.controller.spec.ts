import { WorkspaceEntity } from '../../../../src/modules/workspace/repository/entities/workspace.entity';
import { SkillWorkspaceController } from '../../../../src/modules/skill/controllers/skill.workspace.controller';

// The list says how many of the workspace's agents use each skill. Builtin
// templates can't be attached (adding one copies it), so the template list
// gets no count.

const mockSkillService = {
    findAllByWorkspace: jest.fn().mockResolvedValue([{ id: 's1' }]),
    getTotalByWorkspace: jest.fn().mockResolvedValue(1),
    countChatbotsBySkills: jest.fn().mockResolvedValue(new Map()),
    mapList: jest.fn().mockReturnValue([]),
};

const mockPaginationService = { totalPage: jest.fn().mockReturnValue(1) };

describe('SkillWorkspaceController.list', () => {
    const workspace = { id: 'workspace-1' } as WorkspaceEntity;
    const paging = { _search: {}, _limit: 10, _offset: 0, _order: {} } as any;
    const request = { __language: 'vi' } as any;
    let controller: SkillWorkspaceController;

    beforeEach(() => {
        jest.clearAllMocks();
        controller = new SkillWorkspaceController(
            mockSkillService as any,
            {} as any,
            mockPaginationService as any,
            {} as any
        );
    });

    // source=all holds the workspace's own skills too (review on #928).
    it.each([undefined, 'all'])(
        "counts the workspace's agents per skill for source=%s",
        async source => {
            await controller.list(workspace, paging, request, source);

            expect(mockSkillService.countChatbotsBySkills).toHaveBeenCalledWith(
                'workspace-1',
                ['s1']
            );
        }
    );

    it('skips the count for source=template', async () => {
        await controller.list(workspace, paging, request, 'template');

        expect(mockSkillService.countChatbotsBySkills).not.toHaveBeenCalled();
        expect(mockSkillService.mapList).toHaveBeenCalledWith(
            [{ id: 's1' }],
            'vi',
            undefined
        );
    });
});
