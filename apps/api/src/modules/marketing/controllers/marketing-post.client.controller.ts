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
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    Post,
    Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
    PaginationQuery,
    PaginationQueryFilterDate,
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
    MARKETING_POST_LIST_AVAILABLE_ORDER_BY,
    MARKETING_POST_LIST_AVAILABLE_SEARCH,
} from '../constants/marketing-post.constant';
import { MARKETING_POST_PARAM } from '../constants/marketing-post.doc.constant';
import {
    MarketingPostCreateDoc,
    MarketingPostDeleteDoc,
    MarketingPostGetDoc,
    MarketingPostListDoc,
    MarketingPostRetryDoc,
    MarketingPostSuggestSettingsGetDoc,
    MarketingPostSuggestSettingsUpdateDoc,
    MarketingPostUpdateDoc,
    MarketingPostVariantsDoc,
} from '../docs/marketing-post.workspace.doc';
import { MarketingPostSaveRequestDto } from '../dtos/request/marketing-post.save.request.dto';
import { MarketingPostSuggestSettingsRequestDto } from '../dtos/request/marketing-post.suggest-settings.request.dto';
import { MarketingPostVariantsRequestDto } from '../dtos/request/marketing-post.variants.request.dto';
import { MarketingPostGetResponseDto } from '../dtos/response/marketing-post.get.response.dto';
import { MarketingPostSuggestSettingsResponseDto } from '../dtos/response/marketing-post.suggest-settings.response.dto';
import { MarketingPostVariantsResponseDto } from '../dtos/response/marketing-post.variants.response.dto';
import { ENUM_MARKETING_POST_STATUS } from '../enums/marketing-post.enum';
import { MarketingPostEntity } from '../repository/entities/marketing-post.entity';
import { MarketingPostSuggestService } from '../services/marketing-post-suggest.service';
import { MarketingPostVariantService } from '../services/marketing-post-variant.service';
import { MarketingPostService } from '../services/marketing-post.service';
import { toMarketingPostSave } from '../utils/marketing-post-save.util';

// 3rd-party surface of Bài đăng: the workspace comes from the credential, and
// writes act as the member who created it. No photo upload here: posts take
// https links to pictures already online.
@ApiTags('modules.client.marketingPost')
@FeatureFlagProtected(ENUM_FEATURE_FLAG.MARKETING)
@Controller('/marketing/posts')
export class MarketingPostClientController {
    constructor(
        private readonly postService: MarketingPostService,
        private readonly variantService: MarketingPostVariantService,
        private readonly suggestService: MarketingPostSuggestService,
        private readonly paginationService: PaginationService,
        private readonly activityService: ActivityService
    ) {}

    @MarketingPostCreateDoc('client')
    @Response('marketingPost.create')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.CREATE],
    })
    @Post('/')
    async create(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @ClientCredentialPayload() credential: ClientCredentialEntity,
        @Body() body: MarketingPostSaveRequestDto
    ): Promise<IResponse<MarketingPostGetResponseDto>> {
        const post = await this.postService.create(
            workspace.id,
            toMarketingPostSave(body),
            credential.createdBy.id
        );
        await this.log(
            ENUM_ACTIVITY_ACTION.CREATE,
            workspace,
            credential,
            post
        );
        return { data: await this.postService.mapGet(post) };
    }

    @MarketingPostVariantsDoc('client')
    @Response('marketingPost.variants')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.CREATE],
    })
    @HttpCode(HttpStatus.OK)
    @Post('/variants')
    async variants(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Body() body: MarketingPostVariantsRequestDto
    ): Promise<IResponse<MarketingPostVariantsResponseDto>> {
        return {
            data: await this.variantService.write(
                workspace.id,
                workspace.name,
                body
            ),
        };
    }

    @MarketingPostSuggestSettingsGetDoc('client')
    @Response('marketingPost.suggestSettings.get')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @Get('/suggest-settings')
    async getSuggestSettings(
        @WorkspacePayload() workspace: WorkspaceEntity
    ): Promise<IResponse<MarketingPostSuggestSettingsResponseDto>> {
        return { data: await this.suggestService.getSettings(workspace.id) };
    }

    @MarketingPostSuggestSettingsUpdateDoc('client')
    @Response('marketingPost.suggestSettings.update')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @Put('/suggest-settings')
    async updateSuggestSettings(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @ClientCredentialPayload() credential: ClientCredentialEntity,
        @Body() body: MarketingPostSuggestSettingsRequestDto
    ): Promise<IResponse<MarketingPostSuggestSettingsResponseDto>> {
        const data = await this.suggestService.updateSettings(
            workspace.id,
            body
        );
        await this.activityService.createByUserWithWorkspace(
            credential.createdBy,
            workspace,
            {
                action: ENUM_ACTIVITY_ACTION.UPDATE,
                subject: ENUM_POLICY_SUBJECT.MARKETING,
                metadata: {
                    kind: 'postSuggestSettings',
                    enabled: data.enabled,
                },
            }
        );
        return { data };
    }

    @MarketingPostListDoc('client')
    @ResponsePaging('marketingPost.list')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @Get('/')
    async list(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @PaginationQuery({
            availableSearch: MARKETING_POST_LIST_AVAILABLE_SEARCH,
            availableOrderBy: MARKETING_POST_LIST_AVAILABLE_ORDER_BY,
            defaultOrderBy: 'createdAt',
            defaultOrderDirection: ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC,
        })
        { _search, _limit, _offset, _order }: PaginationListDto,
        @PaginationQueryFilterInEnum(
            'status',
            undefined,
            ENUM_MARKETING_POST_STATUS
        )
        status?: Record<string, any>,
        @PaginationQueryFilterDate('scheduledAt')
        scheduledAt?: Record<string, any>
    ): Promise<IResponsePaging<MarketingPostGetResponseDto>> {
        const find: Record<string, any> = {
            ..._search,
            ...status,
            ...scheduledAt,
        };
        const [posts, total] = await Promise.all([
            this.postService.findAll(workspace.id, find, {
                paging: { limit: _limit, offset: _offset },
                // Pin ties (a null scheduledAt sorts together) so paging never repeats a row.
                order: {
                    ..._order,
                    id:
                        Object.values(_order)[0] ??
                        ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC,
                },
            }),
            this.postService.getTotal(workspace.id, find),
        ]);
        return {
            _pagination: {
                total,
                totalPage: this.paginationService.totalPage(total, _limit),
            },
            data: this.postService.mapList(posts),
        };
    }

    @MarketingPostGetDoc('client')
    @Response('marketingPost.get')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @Get(`/:${MARKETING_POST_PARAM}`)
    async get(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param(MARKETING_POST_PARAM) id: string
    ): Promise<IResponse<MarketingPostGetResponseDto>> {
        const post = await this.postService.findOneOrFail(id, workspace.id);
        return { data: await this.postService.mapGet(post) };
    }

    @MarketingPostUpdateDoc('client')
    @Response('marketingPost.update')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @Put(`/:${MARKETING_POST_PARAM}`)
    async update(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @ClientCredentialPayload() credential: ClientCredentialEntity,
        @Param(MARKETING_POST_PARAM) id: string,
        @Body() body: MarketingPostSaveRequestDto
    ): Promise<IResponse<MarketingPostGetResponseDto>> {
        const post = await this.postService.update(
            id,
            workspace.id,
            toMarketingPostSave(body),
            credential.createdBy.id
        );
        await this.log(
            ENUM_ACTIVITY_ACTION.UPDATE,
            workspace,
            credential,
            post
        );
        return { data: await this.postService.mapGet(post) };
    }

    @MarketingPostRetryDoc('client')
    @Response('marketingPost.retry')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @HttpCode(HttpStatus.OK)
    @Post(`/:${MARKETING_POST_PARAM}/retry`)
    async retry(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @ClientCredentialPayload() credential: ClientCredentialEntity,
        @Param(MARKETING_POST_PARAM) id: string
    ): Promise<IResponse<MarketingPostGetResponseDto>> {
        const post = await this.postService.retry(id, workspace.id);
        await this.log(
            ENUM_ACTIVITY_ACTION.UPDATE,
            workspace,
            credential,
            post
        );
        return { data: await this.postService.mapGet(post) };
    }

    @MarketingPostDeleteDoc('client')
    @Response('marketingPost.delete')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.DELETE],
    })
    @Delete(`/:${MARKETING_POST_PARAM}`)
    async remove(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @ClientCredentialPayload() credential: ClientCredentialEntity,
        @Param(MARKETING_POST_PARAM) id: string
    ): Promise<IResponse> {
        const post = await this.postService.findOneOrFail(id, workspace.id);
        await this.postService.remove(id, workspace.id);
        await this.log(
            ENUM_ACTIVITY_ACTION.DELETE,
            workspace,
            credential,
            post
        );
        return {};
    }

    private log(
        action: ENUM_ACTIVITY_ACTION,
        workspace: WorkspaceEntity,
        credential: ClientCredentialEntity,
        post: MarketingPostEntity
    ) {
        return this.activityService.createByUserWithWorkspace(
            credential.createdBy,
            workspace,
            {
                action,
                subject: ENUM_POLICY_SUBJECT.MARKETING,
                metadata: {
                    id: post.id,
                    kind: 'post',
                    text: post.text.slice(0, 80),
                    status: post.status,
                },
            }
        );
    }
}
