import {
    Doc,
    DocAuth,
    DocGuard,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { WorkspaceDocParamsId } from '@app/modules/workspace/constants/workspace.doc.constant';
import { applyDecorators, HttpStatus } from '@nestjs/common';
import { AgentLearnDocParamsId } from '../constants/agent-learn.doc.constant';
import { AgentLearnChatbotRequestDto } from '../dtos/request/agent-learn.chatbot.request.dto';
import { AgentLearnStartRequestDto } from '../dtos/request/agent-learn.start.request.dto';
import { AgentLearnRunResponseDto } from '../dtos/response/agent-learn.run.response.dto';

export function AgentLearnWorkspaceStartDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'learn the shop from picked channels (profile + recent chats) in the background',
            description:
                'Returns the run at once; poll it with GET learn/:learnRunId. One run per workspace at a time. Chats are read live and never stored.',
        }),
        DocRequest({
            params: WorkspaceDocParamsId,
            dto: AgentLearnStartRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse<AgentLearnRunResponseDto>('agentBuilder.learn.start', {
            httpStatus: HttpStatus.ACCEPTED,
            dto: AgentLearnRunResponseDto,
        })
    );
}

export function AgentLearnWorkspaceListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'learn runs still working, or done with a draft not yet used (agent list cards)',
        }),
        DocRequest({ params: WorkspaceDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse<AgentLearnRunResponseDto>('agentBuilder.learn.list', {
            dto: AgentLearnRunResponseDto,
            isArray: true,
        })
    );
}

export function AgentLearnWorkspaceGetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'a learn run: status, step, and the draft once done' }),
        DocRequest({ params: AgentLearnDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse<AgentLearnRunResponseDto>('agentBuilder.learn.get', {
            dto: AgentLearnRunResponseDto,
        })
    );
}

export function AgentLearnWorkspaceCancelDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'stop a learn run, or drop its draft; tokens already spent stay counted',
        }),
        DocRequest({ params: AgentLearnDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse<AgentLearnRunResponseDto>('agentBuilder.learn.cancel', {
            dto: AgentLearnRunResponseDto,
        })
    );
}

export function AgentLearnWorkspaceChatbotDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'link a done run to the agent the builder made from its draft',
            description:
                'Opening the run again (bell, agent list) then opens that agent instead of a new draft.',
        }),
        DocRequest({
            params: AgentLearnDocParamsId,
            dto: AgentLearnChatbotRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse<AgentLearnRunResponseDto>('agentBuilder.learn.chatbot', {
            dto: AgentLearnRunResponseDto,
        })
    );
}
