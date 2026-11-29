import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ENUM_WORKSPACE_STATUS } from 'src/modules/workspace/enums/workspace.enum';
import { ENUM_WORKSPACE_STATUS_CODE_ERROR } from 'src/modules/workspace/enums/workspace.status-code.enum';
import { WorkspaceGuard } from 'src/modules/workspace/guards/workspace.guard';

describe('WorkspaceGuard', () => {
    const workspaceService = { findOneByIdOrSlug: jest.fn() };
    const workspaceMemberService = { isUserMemberOfWorkspace: jest.fn() };
    const guard = new WorkspaceGuard(
        workspaceService as any,
        workspaceMemberService as any
    );
    const context = (request: Record<string, any>) =>
        ({ switchToHttp: () => ({ getRequest: () => request }) }) as any;

    beforeEach(() => {
        jest.resetAllMocks();
    });

    it('loads an active workspace onto the request', async () => {
        const workspace = { id: 'w1', status: ENUM_WORKSPACE_STATUS.ACTIVE };
        workspaceService.findOneByIdOrSlug.mockResolvedValue(workspace);
        const request: Record<string, any> = { params: { workspace: 'w1' } };

        await expect(guard.canActivate(context(request))).resolves.toBe(true);
        expect(request.__workspace).toBe(workspace);
    });

    it('locks a workspace an admin suspended, for a member of it', async () => {
        workspaceService.findOneByIdOrSlug.mockResolvedValue({
            id: 'w1',
            status: ENUM_WORKSPACE_STATUS.SUSPENDED,
            owner: { id: 'owner-1' },
        });
        workspaceMemberService.isUserMemberOfWorkspace.mockResolvedValue(true);

        const result = guard.canActivate(
            context({
                params: { workspace: 'w1' },
                __user: { id: 'user-1' },
            })
        );

        await expect(result).rejects.toBeInstanceOf(ForbiddenException);
        await expect(result).rejects.toMatchObject({
            response: {
                statusCode: ENUM_WORKSPACE_STATUS_CODE_ERROR.SUSPENDED,
                message: 'workspace.error.suspended',
            },
        });
    });

    // #658 Q18 (WS-C21): a stranger must not learn that a suspended workspace
    // exists — the same 404 a missing slug answers, not a 403 that names it.
    it('answers a stranger the same 404 as a missing workspace', async () => {
        workspaceService.findOneByIdOrSlug.mockResolvedValue({
            id: 'w1',
            status: ENUM_WORKSPACE_STATUS.SUSPENDED,
            owner: { id: 'owner-1' },
        });
        workspaceMemberService.isUserMemberOfWorkspace.mockResolvedValue(false);

        const result = guard.canActivate(
            context({
                params: { workspace: 'ws-slug' },
                __user: { id: 'stranger-1' },
            })
        );

        await expect(result).rejects.toBeInstanceOf(NotFoundException);
        await expect(result).rejects.toMatchObject({
            response: {
                statusCode: ENUM_WORKSPACE_STATUS_CODE_ERROR.NOT_FOUND,
            },
        });
    });

    it('lets the owner of a suspended workspace know it is suspended', async () => {
        workspaceService.findOneByIdOrSlug.mockResolvedValue({
            id: 'w1',
            status: ENUM_WORKSPACE_STATUS.SUSPENDED,
            owner: { id: 'owner-1' },
        });

        const result = guard.canActivate(
            context({
                params: { workspace: 'w1' },
                __user: { id: 'owner-1' },
            })
        );

        await expect(result).rejects.toBeInstanceOf(ForbiddenException);
        expect(
            workspaceMemberService.isUserMemberOfWorkspace
        ).not.toHaveBeenCalled();
    });
});
