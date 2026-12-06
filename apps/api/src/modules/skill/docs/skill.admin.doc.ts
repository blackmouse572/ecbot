import {
    BatchIdsRequestDto,
    BatchIdsWithActiveRequestDto,
} from '@app/common/batch/dtos/batch.request.dto';
import { BatchResultResponseDto } from '@app/common/batch/dtos/batch.response.dto';
import {
    Doc,
    DocAuth,
    DocGuard,
    DocRequest,
    DocResponse,
    DocResponsePaging,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { DatabaseIdResponseDto } from '@app/common/database/dtos/response/database.id.response.dto';
import { applyDecorators } from '@nestjs/common';
import { SkillDocParamsId } from '../constants/skill.doc.constant';
import { CreateSkillRequestDto } from '../dtos/request/create-skill.request.dto';
import { UpdateSkillRequestDto } from '../dtos/request/update-skill.request.dto';
import { SkillGetResponseDto } from '../dtos/response/skill.get.response.dto';
import { SkillListResponseDto } from '../dtos/response/skill.list.response.dto';

export function SkillAdminListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'list skills — builtin templates or all skills system-wide',
        }),
        DocRequest({
            queries: [
                {
                    name: 'source',
                    required: false,
                    enum: ['builtin', 'all'],
                },
                {
                    name: 'workspace',
                    required: false,
                    type: 'string',
                    description:
                        'Workspace id: skills that workspace owns. Implies source=all',
                },
                {
                    name: 'chatbot',
                    required: false,
                    type: 'string',
                    description:
                        'Chatbot id: skills attached to that agent. Implies source=all',
                },
            ],
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponsePaging<SkillListResponseDto>('skill.list.success', {
            dto: SkillListResponseDto,
        })
    );
}

export function SkillAdminGetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'get a builtin skill template (with instructions)' }),
        DocRequest({ params: [...SkillDocParamsId] }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse('skill.get.success', { dto: SkillGetResponseDto })
    );
}

export function SkillAdminCreateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'create a builtin skill template' }),
        DocRequest({
            dto: CreateSkillRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse('skill.create.success', { dto: DatabaseIdResponseDto })
    );
}

export function SkillAdminUpdateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'update a builtin skill template' }),
        DocRequest({
            params: [...SkillDocParamsId],
            dto: UpdateSkillRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse('skill.update.success', { dto: DatabaseIdResponseDto })
    );
}

export function SkillAdminDeleteDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'delete a builtin skill template' }),
        DocRequest({ params: [...SkillDocParamsId] }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse('skill.delete.success')
    );
}

export function SkillAdminBatchStatusDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'turn several skills on or off',
            description:
                '`active` sets ACTIVE or INACTIVE on every skill in `ids`, builtin templates and workspace skills alike.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: BatchIdsWithActiveRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<BatchResultResponseDto>('skill.batchStatus.success', {
            dto: BatchResultResponseDto,
        })
    );
}

export function SkillAdminBatchDeleteDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'delete several skills',
            description:
                'Soft delete every skill in `ids`. Agents stop using them; a deleted builtin template leaves every workspace gallery.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: BatchIdsRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<BatchResultResponseDto>('skill.batchDelete.success', {
            dto: BatchResultResponseDto,
        })
    );
}
