import {
    BatchIdsRequestDto,
    BatchIdsWithActiveRequestDto,
} from '@app/common/batch/dtos/batch.request.dto';
import { BatchResultResponseDto } from '@app/common/batch/dtos/batch.response.dto';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { applyDecorators } from '@nestjs/common';
import {
    Doc,
    DocAuth,
    DocGuard,
    DocRequest,
    DocResponse,
    DocResponsePaging,
} from 'src/common/doc/decorators/doc.decorator';
import {
    ChatbotAdminDocParamsId,
    ChatbotAdminDocQueryWorkspace,
} from '../constants/chatbot.admin.doc.constant';
import {
    ChatbotDocQueryStatus,
    ChatbotDocQueryType,
} from '../constants/chatbot.doc.constant';
import { ChatbotUpdateRequestDto } from '../dtos/request/chatbot.update.request.dto';
import { ChatbotAdminResponseDto } from '../dtos/response/chatbot.admin.response.dto';

export function ChatbotAdminListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'get all chatbots (admin)',
        }),
        DocRequest({
            queries: [
                ...ChatbotDocQueryStatus,
                ...ChatbotDocQueryType,
                ...ChatbotAdminDocQueryWorkspace,
            ],
        }),
        DocAuth({
            xApiKey: true,
            jwtAccessToken: true,
        }),
        DocGuard({ role: true, policy: true }),
        DocResponsePaging<ChatbotAdminResponseDto>('chatbot.admin.list', {
            dto: ChatbotAdminResponseDto,
        })
    );
}

export function ChatbotAdminGetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'get detail of chatbot (admin)',
        }),
        DocRequest({
            params: ChatbotAdminDocParamsId,
        }),
        DocAuth({
            xApiKey: true,
            jwtAccessToken: true,
        }),
        DocGuard({ role: true, policy: true }),
        DocResponse<ChatbotAdminResponseDto>('chatbot.admin.get', {
            dto: ChatbotAdminResponseDto,
        })
    );
}

export function ChatbotAdminUpdateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'update a chatbot (admin)',
            description:
                'Partial update: only the fields in the body change, and a field left out keeps its stored value. Send null to clear an optional field.',
        }),
        DocRequest({
            params: ChatbotAdminDocParamsId,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: ChatbotUpdateRequestDto,
        }),
        DocAuth({
            xApiKey: true,
            jwtAccessToken: true,
        }),
        DocGuard({ role: true, policy: true }),
        DocResponse('chatbot.admin.update')
    );
}

export function ChatbotAdminDeleteDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'delete a chatbot (admin)',
        }),
        DocRequest({
            params: ChatbotAdminDocParamsId,
        }),
        DocAuth({
            xApiKey: true,
            jwtAccessToken: true,
        }),
        DocGuard({ role: true, policy: true }),
        DocResponse('chatbot.admin.delete')
    );
}

export function ChatbotAdminBatchStatusDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'turn several chatbots on or off (admin)',
            description:
                '`active: true` turns every chatbot in `ids` on, false turns them off, across workspaces.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: BatchIdsWithActiveRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<BatchResultResponseDto>('chatbot.admin.batchStatus', {
            dto: BatchResultResponseDto,
        })
    );
}

export function ChatbotAdminBatchDeleteDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'delete several chatbots (admin)',
            description:
                'Soft delete every chatbot in `ids`, like the single delete: their channels are unlinked and stay.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: BatchIdsRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<BatchResultResponseDto>('chatbot.admin.batchDelete', {
            dto: BatchResultResponseDto,
        })
    );
}
