import { ENUM_ACTIVITY_ACTION } from '@app/modules/activity/enums/activity.enum';
import { ActivityService } from '@app/modules/activity/services/activity.service';
import {
    ClientCredentialPayload,
    ClientCredentialProtected,
} from '@app/modules/client-credential/decorators/client-credential.decorator';
import { ClientCredentialEntity } from '@app/modules/client-credential/repository/entities/client-credential.entity';
import { FeatureFlagProtected } from '@app/modules/feature-flag/decorators/feature-flag.decorator';
import { ENUM_FEATURE_FLAG } from '@app/modules/feature-flag/enums/feature-flag.enum';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { WorkspacePayload } from '@app/modules/workspace/decorators/workspace.decorator';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    Patch,
    Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
    PaginationQuery,
    PaginationQueryFilterInBoolean,
    PaginationQueryFilterInEnum,
} from 'src/common/pagination/decorators/pagination.decorator';
import { PaginationListDto } from 'src/common/pagination/dtos/pagination.list.dto';
import { ENUM_PAGINATION_ORDER_DIRECTION_TYPE } from 'src/common/pagination/enums/pagination.enum';
import { PaginationService } from 'src/common/pagination/services/pagination.service';
import {
    Response,
    ResponsePaging,
} from 'src/common/response/decorators/response.decorator';
import {
    IResponse,
    IResponsePaging,
} from 'src/common/response/interfaces/response.interface';
import {
    MARKETING_SEND_LIST_AVAILABLE_ORDER_BY,
    MARKETING_SEND_LIST_AVAILABLE_SEARCH,
} from '../constants/marketing-send.constant';
import { MARKETING_SEND_PARAM } from '../constants/marketing-send.doc.constant';
import {
    MarketingSendCreateDoc,
    MarketingSendDraftDoc,
    MarketingSendGetDoc,
    MarketingSendListDoc,
    MarketingSendRepliesDoc,
    MarketingSendUpdateDoc,
} from '../docs/marketing-send.workspace.doc';
import { MarketingSendCreateRequestDto } from '../dtos/request/marketing-send.create.request.dto';
import { MarketingSendDraftRequestDto } from '../dtos/request/marketing-send.draft.request.dto';
import { MarketingSendUpdateRequestDto } from '../dtos/request/marketing-send.update.request.dto';
import {
    MarketingSendGetResponseDto,
    MarketingSendListResponseDto,
    MarketingSendReplyResponseDto,
} from '../dtos/response/marketing-send.get.response.dto';
import { MarketingSendDraftResponseDto } from '../dtos/response/marketing-send.draft.response.dto';
import { ENUM_MARKETING_TODO } from '../enums/marketing-overview.enum';
import { ENUM_MARKETING_SEND_MODE } from '../enums/marketing-send.enum';
import { IMarketingStep } from '../interfaces/marketing-step.interface';
import { MarketingSendEntity } from '../repository/entities/marketing-send.entity';
import { MarketingDraftService } from '../services/marketing-draft.service';
import { MarketingSendService } from '../services/marketing-send.service';

// 3rd-party surface of Gửi theo giai đoạn and Đã gửi: the workspace comes
// from the credential, and writes act as the member who created it.
@ApiTags('modules.client.marketingSend')
@FeatureFlagProtected(ENUM_FEATURE_FLAG.MARKETING)
@Controller('/marketing/sends')
export class MarketingSendClientController {
    constructor(
        private readonly sendService: MarketingSendService,
        private readonly draftService: MarketingDraftService,
        private readonly paginationService: PaginationService,
        private readonly activityService: ActivityService
    ) {}

    @MarketingSendCreateDoc('client')
    @Response('marketingSend.create')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.CREATE],
    })
    @Post('/')
    async create(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @ClientCredentialPayload() credential: ClientCredentialEntity,
        @Body() body: MarketingSendCreateRequestDto
    ): Promise<IResponse<MarketingSendGetResponseDto>> {
        const {
            name,
            mode,
            text,
            imageUrl,
            buttons,
            followUps,
            steps,
            stopOnOrder,
            stopOnReply,
            ...audience
        } = body;
        const send = await this.sendService.create(
            workspace.id,
            {
                name,
                mode,
                text,
                imageUrl,
                buttons,
                followUps,
                // Checked step by step in the service (marketingStepsError).
                steps: steps as IMarketingStep[] | undefined,
                stopOnOrder,
                stopOnReply,
                audience,
            },
            credential.createdBy.id
        );
        await this.log(
            ENUM_ACTIVITY_ACTION.CREATE,
            workspace,
            credential,
            send
        );
        return { data: await this.sendService.mapGet(send) };
    }

    @MarketingSendDraftDoc('client')
    @Response('marketingSend.draft')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.CREATE],
    })
    @HttpCode(HttpStatus.OK)
    @Post('/draft')
    async draft(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Body() body: MarketingSendDraftRequestDto
    ): Promise<IResponse<MarketingSendDraftResponseDto>> {
        return {
            data: await this.draftService.draft(
                workspace.id,
                workspace.name,
                body
            ),
        };
    }

    @MarketingSendListDoc('client')
    @ResponsePaging('marketingSend.list')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @Get('/')
    async list(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @PaginationQuery({
            availableSearch: MARKETING_SEND_LIST_AVAILABLE_SEARCH,
            availableOrderBy: MARKETING_SEND_LIST_AVAILABLE_ORDER_BY,
            defaultOrderBy: 'createdAt',
            defaultOrderDirection: ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC,
        })
        { _search, _limit, _offset, _order }: PaginationListDto,
        @PaginationQueryFilterInEnum(
            'mode',
            undefined,
            ENUM_MARKETING_SEND_MODE
        )
        mode?: Record<string, any>,
        @PaginationQueryFilterInEnum(
            'audience.preset',
            undefined,
            ENUM_MARKETING_TODO,
            { queryField: 'preset' }
        )
        preset?: Record<string, any>,
        @PaginationQueryFilterInBoolean('active', [true, false])
        active?: Record<string, any>
    ): Promise<IResponsePaging<MarketingSendListResponseDto>> {
        const find: Record<string, any> = {
            ..._search,
            ...mode,
            ...preset,
            ...active,
        };
        const [sends, total] = await Promise.all([
            this.sendService.findAll(workspace.id, find, {
                paging: { limit: _limit, offset: _offset },
                // Pin ties (results are often equal) so paging never repeats a row.
                order: {
                    ..._order,
                    id:
                        Object.values(_order)[0] ??
                        ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC,
                },
            }),
            this.sendService.getTotal(workspace.id, find),
        ]);
        return {
            _pagination: {
                total,
                totalPage: this.paginationService.totalPage(total, _limit),
            },
            data: await this.sendService.mapList(sends),
        };
    }

    @MarketingSendGetDoc('client')
    @Response('marketingSend.get')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @Get(`/:${MARKETING_SEND_PARAM}`)
    async get(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param(MARKETING_SEND_PARAM) id: string
    ): Promise<IResponse<MarketingSendGetResponseDto>> {
        const send = await this.sendService.findOneOrFail(id, workspace.id);
        return { data: await this.sendService.mapGet(send) };
    }

    @MarketingSendUpdateDoc('client')
    @Response('marketingSend.update')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @Patch(`/:${MARKETING_SEND_PARAM}`)
    async update(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @ClientCredentialPayload() credential: ClientCredentialEntity,
        @Param(MARKETING_SEND_PARAM) id: string,
        @Body() body: MarketingSendUpdateRequestDto
    ): Promise<IResponse<MarketingSendGetResponseDto>> {
        const send = await this.sendService.update(id, workspace.id, body);
        await this.log(
            ENUM_ACTIVITY_ACTION.UPDATE,
            workspace,
            credential,
            send
        );
        return { data: await this.sendService.mapGet(send) };
    }

    @MarketingSendRepliesDoc('client')
    @ResponsePaging('marketingSend.replies')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @Get(`/:${MARKETING_SEND_PARAM}/replies`)
    async replies(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param(MARKETING_SEND_PARAM) id: string,
        @PaginationQuery() { _limit, _offset }: PaginationListDto
    ): Promise<IResponsePaging<MarketingSendReplyResponseDto>> {
        const send = await this.sendService.findOneOrFail(id, workspace.id);
        const [replies, stats] = await Promise.all([
            this.sendService.replies(send.id, _limit, _offset),
            this.sendService.stats(send.id),
        ]);
        return {
            _pagination: {
                total: stats.replied,
                totalPage: this.paginationService.totalPage(
                    stats.replied,
                    _limit
                ),
            },
            data: this.sendService.mapReplies(replies),
        };
    }

    private log(
        action: ENUM_ACTIVITY_ACTION,
        workspace: WorkspaceEntity,
        credential: ClientCredentialEntity,
        send: MarketingSendEntity
    ) {
        return this.activityService.createByUserWithWorkspace(
            credential.createdBy,
            workspace,
            {
                action,
                subject: ENUM_POLICY_SUBJECT.MARKETING,
                metadata: { id: send.id, name: send.name, mode: send.mode },
            }
        );
    }
}
