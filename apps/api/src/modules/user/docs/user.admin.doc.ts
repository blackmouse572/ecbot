import { HttpStatus, applyDecorators } from '@nestjs/common';
import {
    Doc,
    DocAuth,
    DocRequest,
    DocGuard,
    DocResponse,
    DocResponsePaging,
} from 'src/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from 'src/common/doc/enums/doc.enum';
import { AuthImpersonateResponseDto } from 'src/modules/auth/dtos/response/auth.impersonate.response.dto';
import {
    UserDocParamsId,
    UserDocQueryCountry,
    UserDocQueryRoleType,
    UserDocQueryStatus,
} from 'src/modules/user/constants/user.doc.constant';
import { BatchIdsRequestDto } from '@app/common/batch/dtos/batch.request.dto';
import { BatchResultResponseDto } from '@app/common/batch/dtos/batch.response.dto';
import { UserBatchStatusRequestDto } from 'src/modules/user/dtos/request/user.batch-status.request.dto';
import { UserCreateRequestDto } from 'src/modules/user/dtos/request/user.create.request.dto';
import { UserUpdateStatusRequestDto } from 'src/modules/user/dtos/request/user.update-status.request.dto';
import { UserUpdateRequestDto } from 'src/modules/user/dtos/request/user.update.request.dto';
import { UserCreateResponseDto } from 'src/modules/user/dtos/response/user.create.response.dto';
import { UserListResponseDto } from 'src/modules/user/dtos/response/user.list.response.dto';
import { UserProfileResponseDto } from 'src/modules/user/dtos/response/user.profile.response.dto';

export function UserAdminListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'get all users',
        }),
        DocRequest({
            queries: [
                ...UserDocQueryStatus,
                ...UserDocQueryRoleType,
                ...UserDocQueryCountry,
            ],
        }),
        DocAuth({
            xApiKey: true,
            jwtAccessToken: true,
        }),
        DocGuard({ role: true, policy: true }),
        DocResponsePaging<UserListResponseDto>('user.list', {
            dto: UserListResponseDto,
        })
    );
}

export function UserAdminGetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'get detail an user',
        }),
        DocRequest({
            params: UserDocParamsId,
        }),
        DocAuth({
            xApiKey: true,
            jwtAccessToken: true,
        }),
        DocGuard({ role: true, policy: true }),
        DocResponse<UserProfileResponseDto>('user.get', {
            dto: UserProfileResponseDto,
        })
    );
}

export function UserAdminCreateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'create a user',
        }),
        DocAuth({
            xApiKey: true,
            jwtAccessToken: true,
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: UserCreateRequestDto,
        }),
        DocGuard({ role: true, policy: true }),
        DocResponse<UserCreateResponseDto>('user.create', {
            httpStatus: HttpStatus.CREATED,
            dto: UserCreateResponseDto,
        })
    );
}

export function UserAdminUpdateStatusDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'update status of user',
        }),
        DocRequest({
            params: UserDocParamsId,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: UserUpdateStatusRequestDto,
        }),
        DocAuth({
            xApiKey: true,
            jwtAccessToken: true,
        }),
        DocGuard({ role: true, policy: true }),
        DocResponse('user.updateStatus')
    );
}

export function UserAdminUpdateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'update a user',
        }),
        DocRequest({
            params: UserDocParamsId,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: UserUpdateRequestDto,
        }),
        DocAuth({
            xApiKey: true,
            jwtAccessToken: true,
        }),
        DocGuard({ role: true, policy: true }),
        DocResponse('user.update')
    );
}

export function UserAdminImpersonateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'impersonate a user' }),
        DocRequest({ params: UserDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<AuthImpersonateResponseDto>('user.impersonate', {
            dto: AuthImpersonateResponseDto,
        })
    );
}

export function UserAdminVerifyEmailDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'mark the email of a user as verified' }),
        DocRequest({ params: UserDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse('user.verifyEmail')
    );
}

export function UserAdminBatchVerifyEmailDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'mark the email of several users as verified',
            description:
                'Verify every user in `ids`. A user already verified counts as succeeded; an admin cannot include their own account.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: BatchIdsRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<BatchResultResponseDto>('user.batchVerifyEmail', {
            dto: BatchResultResponseDto,
        })
    );
}

export function UserAdminBatchStatusDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'update status of several users',
            description:
                'Set `status` on every user in `ids`. BLOCKED is permanent and emails each user; a user already BLOCKED fails with user.error.statusInvalid.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: UserBatchStatusRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<BatchResultResponseDto>('user.batchStatus', {
            dto: BatchResultResponseDto,
        })
    );
}
