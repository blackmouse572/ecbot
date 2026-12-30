import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    ParseUUIDPipe,
    Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'src/common/response/decorators/response.decorator';
import { IResponse } from 'src/common/response/interfaces/response.interface';
import { ApiKeyProtected } from 'src/modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessProtected,
    AuthJwtPayload,
} from 'src/modules/auth/decorators/auth.jwt.decorator';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from 'src/modules/policy/enums/policy.enum';
import { UserProtected } from 'src/modules/user/decorators/user.decorator';
import {
    WorkspacePayload,
    WorkspacePolicyAbilityProtected,
} from 'src/modules/workspace/decorators/workspace.decorator';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import {
    AgentLearnWorkspaceCancelDoc,
    AgentLearnWorkspaceChatbotDoc,
    AgentLearnWorkspaceGetDoc,
    AgentLearnWorkspaceListDoc,
    AgentLearnWorkspaceStartDoc,
} from '../docs/agent-learn.workspace.doc';
import { AgentLearnChatbotRequestDto } from '../dtos/request/agent-learn.chatbot.request.dto';
import { AgentLearnStartRequestDto } from '../dtos/request/agent-learn.start.request.dto';
import { AgentLearnRunResponseDto } from '../dtos/response/agent-learn.run.response.dto';
import { AgentLearnService } from '../services/agent-learn.service';

@ApiTags('modules.workspace.agentBuilder')
@Controller({ version: '1', path: '/:workspace/agent-builder/learn' })
export class AgentLearnWorkspaceController {
    constructor(private readonly agentLearnService: AgentLearnService) {}

    @AgentLearnWorkspaceStartDoc()
    @Response('agentBuilder.learn.start')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.CHATBOT,
        action: [ENUM_POLICY_ACTION.CREATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.ACCEPTED)
    @Post('/')
    async start(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @AuthJwtPayload('user') userId: string,
        @Body()
        { accountIds, fromAccountId, agentName }: AgentLearnStartRequestDto
    ): Promise<IResponse<AgentLearnRunResponseDto>> {
        return {
            data: await this.agentLearnService.start(
                workspace.id,
                userId,
                accountIds,
                fromAccountId,
                agentName
            ),
        };
    }

    @AgentLearnWorkspaceListDoc()
    @Response('agentBuilder.learn.list')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.CHATBOT,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/')
    async list(
        @WorkspacePayload() workspace: WorkspaceEntity
    ): Promise<IResponse<AgentLearnRunResponseDto[]>> {
        return { data: await this.agentLearnService.listOpen(workspace.id) };
    }

    @AgentLearnWorkspaceGetDoc()
    @Response('agentBuilder.learn.get')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.CHATBOT,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/:learnRunId')
    async get(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('learnRunId', ParseUUIDPipe) id: string
    ): Promise<IResponse<AgentLearnRunResponseDto>> {
        return { data: await this.agentLearnService.get(workspace.id, id) };
    }

    @AgentLearnWorkspaceCancelDoc()
    @Response('agentBuilder.learn.cancel')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.CHATBOT,
        action: [ENUM_POLICY_ACTION.CREATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/:learnRunId/cancel')
    async cancel(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('learnRunId', ParseUUIDPipe) id: string
    ): Promise<IResponse<AgentLearnRunResponseDto>> {
        return {
            data: await this.agentLearnService.cancel(workspace.id, id),
        };
    }

    @AgentLearnWorkspaceChatbotDoc()
    @Response('agentBuilder.learn.chatbot')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.CHATBOT,
        action: [ENUM_POLICY_ACTION.CREATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/:learnRunId/chatbot')
    async linkChatbot(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('learnRunId', ParseUUIDPipe) id: string,
        @Body() { chatbotId }: AgentLearnChatbotRequestDto
    ): Promise<IResponse<AgentLearnRunResponseDto>> {
        return {
            data: await this.agentLearnService.linkChatbot(
                workspace.id,
                id,
                chatbotId
            ),
        };
    }
}
