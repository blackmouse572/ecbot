import {
    IResponse,
    IResponsePaging,
} from '@app/common/response/interfaces/response.interface';
import { ApiKeyProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import { AuthJwtAccessProtected } from '@app/modules/auth/decorators/auth.jwt.decorator';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { UserProtected } from '@app/modules/user/decorators/user.decorator';
import {
    WorkspacePayload,
    WorkspaceScopedProtected,
} from '@app/modules/workspace/decorators/workspace.decorator';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import {
    BadRequestException,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Query,
} from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { PaginationQuery } from 'src/common/pagination/decorators/pagination.decorator';
import { ENUM_REQUEST_STATUS_CODE_ERROR } from 'src/common/request/enums/request.status-code.enum';
import { PaginationListDto } from 'src/common/pagination/dtos/pagination.list.dto';
import { PaginationService } from 'src/common/pagination/services/pagination.service';
import {
    Response,
    ResponsePaging,
} from 'src/common/response/decorators/response.decorator';
import { ENUM_FOLLOWUP_STATUS } from '../constants/followup.constant';
import {
    FollowupWorkspaceCancelDoc,
    FollowupWorkspaceListDoc,
} from '../docs/followup.workspace.doc';
import { FollowupListResponseDto } from '../dtos/response/followup.list.response.dto';
import { FollowupService } from '../services/followup.service';

@ApiTags('modules.workspace.followup')
@Controller({
    version: '1',
    path: '/:workspace/followups',
})
export class FollowupWorkspaceController {
    constructor(
        private readonly followupService: FollowupService,
        private readonly paginationService: PaginationService
    ) {}

    @FollowupWorkspaceListDoc()
    @ResponsePaging('followup.workspace.list')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CONVERSATION,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @ApiQuery({ name: 'chatbot', required: false, type: String })
    @ApiQuery({ name: 'conversationId', required: false, type: String })
    @ApiQuery({ name: 'search', required: false, type: String })
    @ApiQuery({
        name: 'status',
        required: false,
        type: String,
        description: `One status or a comma list of: ${Object.values(ENUM_FOLLOWUP_STATUS).join(', ')}`,
    })
    @ApiQuery({ name: 'customer', required: false, type: String })
    @Get('/')
    async list(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @PaginationQuery() { _limit, _offset }: PaginationListDto,
        @Query('chatbot') chatbotId?: string,
        @Query('conversationId') conversationId?: string,
        @Query('search') search?: string,
        // Annotated `string`, not the enum: `design:paramtypes` emits the enum
        // object for an enum-typed param, and the global ValidationPipe
        // (forbidUnknownValues) rejects it as an unknown value. One status or
        // a comma list ("CANCELLED,SKIPPED,FAILED"), checked below.
        @Query('status') status?: string,
        @Query('customer') customerId?: string
    ): Promise<IResponsePaging<FollowupListResponseDto>> {
        const [followups, total] =
            await this.followupService.findAllByWorkspace(workspace.id, {
                conversationId,
                chatbotId,
                customerId,
                search,
                statuses: this.parseStatuses(status),
                limit: _limit,
                offset: _offset,
            });

        return {
            _pagination: {
                total,
                totalPage: this.paginationService.totalPage(total, _limit),
            },
            data: this.followupService.mapList(followups),
        };
    }

    private parseStatuses(value?: string): ENUM_FOLLOWUP_STATUS[] | undefined {
        if (!value) return undefined;
        const allowed = Object.values(ENUM_FOLLOWUP_STATUS) as string[];
        const statuses = value.split(',').map(part => part.trim());
        if (statuses.some(part => !allowed.includes(part))) {
            throw new BadRequestException({
                statusCode: ENUM_REQUEST_STATUS_CODE_ERROR.VALIDATION,
                message: 'request.error.validation',
            });
        }
        return statuses as ENUM_FOLLOWUP_STATUS[];
    }

    @FollowupWorkspaceCancelDoc()
    @Response('followup.workspace.cancel')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CONVERSATION,
        action: [ENUM_POLICY_ACTION.DELETE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Delete('/:id')
    async cancel(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id', ParseUUIDPipe) id: string
    ): Promise<IResponse<{ cancelled: boolean }>> {
        return {
            data: await this.followupService.cancelForWorkspace(
                workspace.id,
                id
            ),
        };
    }
}
