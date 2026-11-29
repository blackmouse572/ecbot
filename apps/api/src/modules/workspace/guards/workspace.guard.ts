import { IRequestApp } from '@app/common/request/interfaces/request.interface';
import {
    BadRequestException,
    CanActivate,
    ExecutionContext,
    ForbiddenException,
    Injectable,
} from '@nestjs/common';
import { ENUM_WORKSPACE_STATUS } from '../enums/workspace.enum';
import { ENUM_WORKSPACE_STATUS_CODE_ERROR } from '../enums/workspace.status-code.enum';
import { WorkspaceOwnerService } from '../services/workspace.owner.service';
import { WorkspaceMemberService } from '../services/workspace.member.service';
import { workspaceNotFoundException } from '../utils/workspace-not-found.util';

@Injectable()
export class WorkspaceGuard implements CanActivate {
    constructor(
        private readonly workspaceService: WorkspaceOwnerService,
        private readonly workspaceMemberService: WorkspaceMemberService
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest<IRequestApp>();
        const { params } = request;
        const { workspaceId, workspace: _workspace, workspaceSlug } = params;
        const workspaceIdOrSlug = workspaceId || workspaceSlug || _workspace;

        if (!workspaceIdOrSlug) {
            throw new BadRequestException({
                statusCode: ENUM_WORKSPACE_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'workspace.error.missingWorkspaceId',
                _error: 'User or workspaceId is missing in the request param',
            });
        }

        const workspace = await this.workspaceService.findOneByIdOrSlug(
            workspaceIdOrSlug as string
        );

        if (!workspace) {
            throw workspaceNotFoundException(workspaceIdOrSlug);
        }

        if (workspace.status === ENUM_WORKSPACE_STATUS.SUSPENDED) {
            // A stranger gets the same 404 a missing slug gets, so a suspended
            // workspace is not a way to confirm it exists; a member is told
            // why it will not open (#WS-C21).
            const isMember =
                !!request.__user &&
                (workspace.owner?.id === request.__user.id ||
                    (await this.workspaceMemberService.isUserMemberOfWorkspace(
                        workspace.id,
                        request.__user.id
                    )));

            if (!isMember) {
                throw workspaceNotFoundException(workspaceIdOrSlug);
            }

            throw new ForbiddenException({
                statusCode: ENUM_WORKSPACE_STATUS_CODE_ERROR.SUSPENDED,
                message: 'workspace.error.suspended',
            });
        }

        request.__workspace = workspace as any;
        return true;
    }
}
