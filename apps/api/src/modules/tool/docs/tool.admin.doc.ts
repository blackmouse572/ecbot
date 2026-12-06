import {
    BatchIdsRequestDto,
    BatchIdsWithActiveRequestDto,
} from '@app/common/batch/dtos/batch.request.dto';
import { BatchResultResponseDto } from '@app/common/batch/dtos/batch.response.dto';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { applyDecorators, HttpStatus } from '@nestjs/common';
import {
    ApiExtraModels,
    ApiProduces,
    ApiResponse,
    getSchemaPath,
} from '@nestjs/swagger';
import { DatabaseIdResponseDto } from 'src/common/database/dtos/response/database.id.response.dto';
import {
    Doc,
    DocAuth,
    DocGuard,
    DocRequest,
    DocResponse,
    DocResponsePaging,
} from 'src/common/doc/decorators/doc.decorator';
import { ResponseDto } from 'src/common/response/dtos/response.dto';
import { ChatbotToolListResponseDto } from 'src/modules/tool/dtos/response/chatbot-tool-list.response.dto';
import {
    ToolAdminDocQueryList,
    ToolDocParamsId,
} from 'src/modules/tool/constants/tool.doc.constant';
import {
    ToolAdminListResponseDto,
    ToolAdminResponseDto,
} from 'src/modules/tool/dtos/response/tool.admin.response.dto';

export function ToolAdminListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'list tools across every workspace' }),
        DocRequest({ queries: ToolAdminDocQueryList }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponsePaging<ToolAdminListResponseDto>('tool.list.success', {
            dto: ToolAdminListResponseDto,
        })
    );
}

export function ToolAdminGetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'get one tool with its invocation stats' }),
        DocRequest({ params: ToolDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<ToolAdminResponseDto>('tool.get.success', {
            dto: ToolAdminResponseDto,
        })
    );
}

export function ToolAdminActivateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'turn a tool an admin inactivated back on' }),
        DocRequest({ params: ToolDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<DatabaseIdResponseDto>('tool.activate.success', {
            dto: DatabaseIdResponseDto,
        })
    );
}

export function ToolAdminInactivateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'turn a tool off for every chatbot that uses it' }),
        DocRequest({ params: ToolDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<DatabaseIdResponseDto>('tool.inactivate.success', {
            dto: DatabaseIdResponseDto,
        })
    );
}

export function ToolAdminDeleteDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'delete a tool in any workspace' }),
        DocRequest({ params: ToolDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<DatabaseIdResponseDto>('tool.delete.success', {
            dto: DatabaseIdResponseDto,
        })
    );
}

export function ToolAdminChatbotListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: "list a chatbot's enabled tools, any workspace",
            description: 'An unknown chatbot gives an empty list, not a 404.',
        }),
        DocRequest({ params: [{ name: 'chatbotId' }] }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        ApiExtraModels(ResponseDto, ChatbotToolListResponseDto),
        ApiProduces('application/json'),
        ApiResponse({
            status: HttpStatus.OK,
            schema: {
                allOf: [{ $ref: getSchemaPath(ResponseDto) }],
                properties: {
                    message: { example: 'tool.chatbot.list.success' },
                    statusCode: { type: 'number', example: HttpStatus.OK },
                    data: {
                        type: 'array',
                        items: {
                            $ref: getSchemaPath(ChatbotToolListResponseDto),
                        },
                    },
                },
            },
        })
    );
}

export function ToolAdminBatchStatusDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'turn several tools on or off, any workspace',
            description:
                '`active: false` turns off every tool in `ids`; `active: true` turns back on only tools an admin turned off (others fail with tool.activate.error.notInactive).',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: BatchIdsWithActiveRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<BatchResultResponseDto>('tool.batchStatus.success', {
            dto: BatchResultResponseDto,
        })
    );
}

export function ToolAdminBatchDeleteDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'delete several tools, any workspace',
            description:
                'Soft delete every tool in `ids`. A tool an agent still has turned on fails with tool.delete.error.referenced.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: BatchIdsRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<BatchResultResponseDto>('tool.batchDelete.success', {
            dto: BatchResultResponseDto,
        })
    );
}
