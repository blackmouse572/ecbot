import { NotFoundException } from '@nestjs/common';
import { ENUM_ACTIVITY_ACTION } from 'src/modules/activity/enums/activity.enum';
import { ENUM_POLICY_SUBJECT } from 'src/modules/policy/enums/policy.enum';
import { ENUM_SKILL_STATUS } from 'src/modules/skill/enums/skill-status.enum';
import { SkillAdminController } from 'src/modules/skill/controllers/skill.admin.controller';

describe('SkillAdminController list', () => {
    const skillService = {
        findAllSystem: jest.fn().mockResolvedValue([]),
        getTotalSystem: jest.fn().mockResolvedValue(0),
        findAllBuiltin: jest.fn().mockResolvedValue([]),
        getTotalBuiltin: jest.fn().mockResolvedValue(0),
        mapList: jest.fn().mockReturnValue([]),
    };
    const paginationService = { totalPage: jest.fn().mockReturnValue(1) };
    const controller = new SkillAdminController(
        skillService as any,
        paginationService as any,
        {} as any
    );
    const paging = { _limit: 20, _offset: 0, _order: {} } as any;

    beforeEach(() => jest.clearAllMocks());

    it('lists builtin templates by default', async () => {
        await controller.list(paging);

        expect(skillService.findAllBuiltin).toHaveBeenCalled();
        expect(skillService.findAllSystem).not.toHaveBeenCalled();
    });

    it('searches every skill when filtered by workspace or agent', async () => {
        const workspace = { workspace: 'w1' };
        const chatbot = { chatbotLinks: { chatbot: 'c1' } };

        await controller.list(paging, undefined, workspace, chatbot);

        const find = {
            ...workspace,
            chatbotLinks: { chatbot: 'c1', deleted: false },
        };
        expect(skillService.findAllSystem).toHaveBeenCalledWith(find, {
            limit: 20,
            offset: 0,
            order: {},
        });
        expect(skillService.getTotalSystem).toHaveBeenCalledWith(find);
        expect(skillService.findAllBuiltin).not.toHaveBeenCalled();
    });
});

describe('SkillAdminController batch actions', () => {
    const skillService = {
        setStatusAny: jest.fn(),
        softDeleteAny: jest.fn(),
    };
    const activityService = { createByUser: jest.fn() };
    const controller = new SkillAdminController(
        skillService as any,
        {} as any,
        activityService as any
    );
    const user: any = { id: 'admin-1' };

    beforeEach(() => jest.clearAllMocks());

    it('turns skills off, in any workspace, and logs each one', async () => {
        skillService.setStatusAny.mockImplementation(async (id: string) => {
            if (id === 's-9')
                throw new NotFoundException('skill.get.error.notFound');
            return { id, name: id, workspace: { id: 'w1' } };
        });

        const res = await controller.batchStatus(
            { ids: ['s-1', 's-9'], active: false },
            user
        );

        expect(skillService.setStatusAny).toHaveBeenCalledWith(
            's-1',
            ENUM_SKILL_STATUS.INACTIVE
        );
        expect(activityService.createByUser).toHaveBeenCalledWith(user, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.SKILL,
            metadata: {
                id: 's-1',
                name: 's-1',
                status: ENUM_SKILL_STATUS.INACTIVE,
                isBuiltin: false,
                workspaceId: 'w1',
            },
        });
        expect(res.data).toEqual({
            succeeded: ['s-1'],
            failed: [{ id: 's-9', reason: 'skill.get.error.notFound' }],
        });
    });

    it('deletes skills the same way the single delete does', async () => {
        skillService.softDeleteAny.mockImplementation(async (id: string) => ({
            id,
            name: id,
            workspace: null,
        }));

        const res = await controller.batchDelete({ ids: ['s-1', 's-2'] }, user);

        expect(skillService.softDeleteAny).toHaveBeenCalledTimes(2);
        expect(activityService.createByUser).toHaveBeenCalledWith(
            user,
            expect.objectContaining({
                action: ENUM_ACTIVITY_ACTION.DELETE,
                metadata: expect.objectContaining({ isBuiltin: true }),
            })
        );
        expect(res.data.succeeded).toEqual(['s-1', 's-2']);
    });
});
