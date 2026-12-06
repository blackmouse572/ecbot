import {
    Doc,
    DocAuth,
    DocGuard,
    DocRequest,
    DocResponse,
    DocResponsePaging,
} from '@app/common/doc/decorators/doc.decorator';
import { applyDecorators } from '@nestjs/common';
import {
    WorkspaceAdminDocParamsId,
    WorkspaceAdminDocQueryList,
} from '../constants/workspace.doc.constant';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { BatchResultResponseDto } from '@app/common/batch/dtos/batch.response.dto';
import { WorkspaceBatchStatusRequestDto } from '../dtos/request/workspace.batch-status.request.dto';
import { WorkspaceUpdateStatusRequestDto } from '../dtos/request/workspace.update-status.request.dto';
import { WorkspaceAdminResponseDto } from '../dtos/response/workspace.admin.response.dto';

export function WorkspaceAdminListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'list every workspace with its owner, member and chatbot counts',
        }),
        DocRequest({ queries: [...WorkspaceAdminDocQueryList] }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponsePaging<WorkspaceAdminResponseDto>('workspace.list', {
            dto: WorkspaceAdminResponseDto,
        })
    );
}

export function WorkspaceAdminGetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'get one workspace with its owner and counts' }),
        DocRequest({ params: [...WorkspaceAdminDocParamsId] }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse('workspace.details', { dto: WorkspaceAdminResponseDto })
    );
}

export function WorkspaceAdminUpdateStatusDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'suspend or reactivate a workspace; suspended ones are locked for members and their agents stop answering',
        }),
        DocRequest({
            params: [...WorkspaceAdminDocParamsId],
            dto: WorkspaceUpdateStatusRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse('workspace.updateStatus')
    );
}

export function WorkspaceAdminBatchStatusDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'suspend or reactivate several workspaces',
            description:
                'Set `status` on every workspace in `ids`. A workspace already in that status counts as succeeded.',
        }),
        DocRequest({
            dto: WorkspaceBatchStatusRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse<BatchResultResponseDto>('workspace.batchStatus', {
            dto: BatchResultResponseDto,
        })
    );
}
