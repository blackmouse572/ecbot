import {
    PaginationQuery,
    PaginationQueryFilterUuidInArray,
} from '@app/common/pagination/decorators/pagination.decorator';
import { PaginationListDto } from '@app/common/pagination/dtos/pagination.list.dto';
import { ENUM_PAGINATION_ORDER_DIRECTION_TYPE } from '@app/common/pagination/enums/pagination.enum';
import { PaginationService } from '@app/common/pagination/services/pagination.service';
import {
    Response,
    ResponsePaging,
} from '@app/common/response/decorators/response.decorator';
import { IResponsePaging } from '@app/common/response/interfaces/response.interface';
import { ApiKeyProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessProtected,
    AuthJwtPayload,
} from '@app/modules/auth/decorators/auth.jwt.decorator';
import { IAuthJwtAccessTokenPayload } from '@app/modules/auth/interfaces/auth.interface';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { UserProtected } from '@app/modules/user/decorators/user.decorator';
import { UserActiveParsePipe } from '@app/modules/user/pipes/user.parse.pipe';
import { UserEntity } from '@app/modules/user/repository/entities/user.entity';
import {
    WorkspacePayload,
    WorkspacePolicyAbilityProtected,
} from '@app/modules/workspace/decorators/workspace.decorator';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
    KnowledgeGapWorkspaceAnswerDoc,
    KnowledgeGapWorkspaceDismissDoc,
    KnowledgeGapWorkspaceListDoc,
} from '../docs/knowledge-gap.workspace.doc';
import { KnowledgeGapAnswerRequestDto } from '../dtos/request/knowledge-gap.answer.request.dto';
import { KnowledgeGapResponseDto } from '../dtos/response/knowledge-gap.response.dto';
import { KnowledgeGapService } from '../services/knowledge-gap.service';

/** "Thiếu kiến thức": questions the agents could not answer. */
@ApiTags('modules.workspace.knowledge-gap')
@Controller({ version: '1', path: ':workspace/knowledge-gaps' })
export class KnowledgeGapWorkspaceController {
    constructor(
        private readonly knowledgeGapService: KnowledgeGapService,
        private readonly paginationService: PaginationService
    ) {}

    @KnowledgeGapWorkspaceListDoc()
    @ResponsePaging('knowledgeGap.list')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.KNOWLEDGE_BASE,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/')
    async list(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @PaginationQuery({
            availableOrderBy: ['askCount', 'lastAskedAt'],
            defaultOrderBy: 'askCount',
            defaultOrderDirection: ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC,
        })
        { _limit, _offset, _order }: PaginationListDto,
        // Hội thoại's Dạy bot card: only what this conversation asked.
        @PaginationQueryFilterUuidInArray('askedConversationIds', {
            queryField: 'conversation',
        })
        conversation?: Record<string, any>
    ): Promise<IResponsePaging<KnowledgeGapResponseDto>> {
        const find: Record<string, any> = { ...conversation };
        const [data, total] = await this.knowledgeGapService.listOpen(
            workspace.id,
            find,
            {
                paging: { limit: _limit, offset: _offset },
                // Ties break on the other column, then id, so pages are stable
                // and the asked order is kept.
                order: {
                    ..._order,
                    ...(_order.lastAskedAt
                        ? {
                              askCount:
                                  ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC,
                          }
                        : {
                              lastAskedAt:
                                  ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC,
                          }),
                    id: ENUM_PAGINATION_ORDER_DIRECTION_TYPE.ASC,
                },
            }
        );

        return {
            data,
            _pagination: {
                total,
                totalPage: this.paginationService.totalPage(total, _limit),
            },
        };
    }

    @KnowledgeGapWorkspaceAnswerDoc()
    @Response('knowledgeGap.answer')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.KNOWLEDGE_BASE,
        action: [ENUM_POLICY_ACTION.CREATE, ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/:gap/answer')
    async answer(
        @AuthJwtPayload<IAuthJwtAccessTokenPayload>('user', UserActiveParsePipe)
        user: UserEntity,
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('gap', ParseUUIDPipe) gapId: string,
        @Body() dto: KnowledgeGapAnswerRequestDto
    ): Promise<void> {
        await this.knowledgeGapService.answer(
            workspace.id,
            gapId,
            dto.answer,
            user.id
        );
    }

    @KnowledgeGapWorkspaceDismissDoc()
    @Response('knowledgeGap.dismiss')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.KNOWLEDGE_BASE,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/:gap/dismiss')
    async dismiss(
        @AuthJwtPayload<IAuthJwtAccessTokenPayload>('user', UserActiveParsePipe)
        user: UserEntity,
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('gap', ParseUUIDPipe) gapId: string
    ): Promise<void> {
        await this.knowledgeGapService.dismiss(workspace.id, gapId, user.id);
    }
}
