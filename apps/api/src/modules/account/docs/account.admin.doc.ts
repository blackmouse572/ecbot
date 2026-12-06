import { ENUM_APP_STATUS_CODE_ERROR } from '@app/app/enums/app.status-code.enum';
import { HttpStatus, applyDecorators } from '@nestjs/common';
import { DatabaseIdResponseDto } from 'src/common/database/dtos/response/database.id.response.dto';
import {
    Doc,
    DocAuth,
    DocDefault,
    DocGuard,
    DocRequest,
    DocResponse,
    DocResponsePaging,
} from 'src/common/doc/decorators/doc.decorator';
import { IDocRequestOptions } from 'src/common/doc/interfaces/doc.interface';
import { ENUM_DOC_REQUEST_BODY_TYPE } from 'src/common/doc/enums/doc.enum';
import {
    AccountDocAuth,
    AccountDocParamsId,
} from '../constants/account.doc.constant';
import { BatchIdsRequestDto } from '@app/common/batch/dtos/batch.request.dto';
import { BatchResultResponseDto } from '@app/common/batch/dtos/batch.response.dto';
import { AccountBatchStatusRequestDto } from '../dtos/request/account.batch-status.request.dto';
import { AccountCreateRequestDto } from '../dtos/request/account.create.request.dto';
import { AccountUpdateStatusRequestDto } from '../dtos/request/account.update-status.request.dto';
import { AccountUpdateRequestDto } from '../dtos/request/account.update.request.dto';
import { AccountGetDetailResponseDto } from '../dtos/response/account.detail.response.dto';
import { AccountListResponseDto } from '../dtos/response/account.list.response.dto';
import { ENUM_ACCOUNT_STATUS } from '../enums/account.enum';

const GUARD = { role: true, policy: true };

// Admin reads span every workspace, so the workspace itself is a filter.
const LIST_REQUEST: IDocRequestOptions = {
    queries: [
        { name: 'status', required: false, enum: ENUM_ACCOUNT_STATUS },
        { name: 'workspace', required: false, type: 'string' },
        { name: 'account', required: false, type: 'string' },
    ],
};

export function AccountAdminListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'get all accounts',
        }),
        DocRequest(LIST_REQUEST),
        DocAuth(AccountDocAuth),
        DocGuard(GUARD),
        DocResponsePaging<AccountListResponseDto>('account.list', {
            dto: AccountListResponseDto,
        })
    );
}

export function AccountAdminGetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'get detail an account',
        }),
        DocRequest({
            params: AccountDocParamsId,
        }),
        DocAuth(AccountDocAuth),
        DocGuard(GUARD),
        DocResponse<AccountGetDetailResponseDto>('account.get', {
            dto: AccountGetDetailResponseDto,
        }),
        DocDefault({
            httpStatus: HttpStatus.NOT_FOUND,
            messagePath: 'account.get.notFound',
            statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
        })
    );
}

export function AccountAdminCreateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'create an account',
        }),
        DocAuth(AccountDocAuth),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountCreateRequestDto,
        }),
        DocGuard(GUARD),
        DocResponse<DatabaseIdResponseDto>('account.create', {
            httpStatus: HttpStatus.CREATED,
            dto: DatabaseIdResponseDto,
        })
    );
}

export function AccountAdminUpdateStatusDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'update status of account',
        }),
        DocRequest({
            params: AccountDocParamsId,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountUpdateStatusRequestDto,
        }),
        DocAuth(AccountDocAuth),
        DocGuard(GUARD),
        DocResponse('account.updateStatus')
    );
}

export function AccountAdminUpdateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'update an account',
        }),
        DocRequest({
            params: AccountDocParamsId,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountUpdateRequestDto,
        }),
        DocAuth(AccountDocAuth),
        DocGuard(GUARD),
        DocResponse('account.update')
    );
}

export function AccountAdminBatchStatusDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'set the status of several accounts',
            description:
                'Set `status` on every account in `ids`, across workspaces. An account already in that status counts as succeeded.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AccountBatchStatusRequestDto,
        }),
        DocAuth(AccountDocAuth),
        DocGuard(GUARD),
        DocResponse<BatchResultResponseDto>('account.batchStatus', {
            dto: BatchResultResponseDto,
        })
    );
}

export function AccountAdminBatchDeleteDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'unlink several accounts',
            description:
                'Unlink every account in `ids` from its own workspace, the same way the workspace unlink does: its conversations are deleted, customers and orders stay.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: BatchIdsRequestDto,
        }),
        DocAuth(AccountDocAuth),
        DocGuard(GUARD),
        DocResponse<BatchResultResponseDto>('account.batchDeleteSync', {
            dto: BatchResultResponseDto,
        })
    );
}

export function AccountAdminBatchRestoreDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'undo an admin unlink',
            description:
                'Bring back accounts deleted by `POST /batch/delete` in the last 10 minutes, with their credentials and their Facebook login. Their conversations stay deleted.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: BatchIdsRequestDto,
        }),
        DocAuth(AccountDocAuth),
        DocGuard(GUARD),
        DocResponse<BatchResultResponseDto>('account.batchRestore', {
            dto: BatchResultResponseDto,
        })
    );
}
