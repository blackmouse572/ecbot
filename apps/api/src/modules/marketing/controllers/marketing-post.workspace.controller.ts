import { ENUM_ACTIVITY_ACTION } from '@app/modules/activity/enums/activity.enum';
import { ActivityService } from '@app/modules/activity/services/activity.service';
import { ApiKeyProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessProtected,
    AuthJwtPayload,
} from '@app/modules/auth/decorators/auth.jwt.decorator';
import { FeatureFlagProtected } from '@app/modules/feature-flag/decorators/feature-flag.decorator';
import { ENUM_FEATURE_FLAG } from '@app/modules/feature-flag/enums/feature-flag.enum';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { UserProtected } from '@app/modules/user/decorators/user.decorator';
import { UserParsePipe } from '@app/modules/user/pipes/user.parse.pipe';
import { UserEntity } from '@app/modules/user/repository/entities/user.entity';
import {
    WorkspacePayload,
    WorkspacePolicyAbilityProtected,
} from '@app/modules/workspace/decorators/workspace.decorator';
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
    UnprocessableEntityException,
    UploadedFile,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import * as multer from 'multer';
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
    MarketingPostCountsDoc,
    MarketingPostCreateDoc,
    MarketingPostDeleteDoc,
    MarketingPostGetDoc,
    MarketingPostImageDoc,
    MarketingPostListDoc,
    MarketingPostRetryDoc,
    MarketingPostSuggestSettingsGetDoc,
    MarketingPostSuggestSettingsUpdateDoc,
    MarketingPostUpdateDoc,
    MarketingPostOccasionDoc,
    MarketingPostVariantsDoc,
} from '../docs/marketing-post.workspace.doc';
import { MarketingPostSaveRequestDto } from '../dtos/request/marketing-post.save.request.dto';
import { MarketingPostSuggestSettingsRequestDto } from '../dtos/request/marketing-post.suggest-settings.request.dto';
import { MarketingPostOccasionRequestDto } from '../dtos/request/marketing-post.occasion.request.dto';
import { MarketingPostVariantsRequestDto } from '../dtos/request/marketing-post.variants.request.dto';
import { MarketingPostSuggestSettingsResponseDto } from '../dtos/response/marketing-post.suggest-settings.response.dto';
import {
    MarketingPostCountsResponseDto,
    MarketingPostGetResponseDto,
} from '../dtos/response/marketing-post.get.response.dto';
import { MarketingPostVariantsResponseDto } from '../dtos/response/marketing-post.variants.response.dto';
import { ENUM_MARKETING_POST_STATUS } from '../enums/marketing-post.enum';
import { MarketingPostEntity } from '../repository/entities/marketing-post.entity';
import { MarketingPostSuggestService } from '../services/marketing-post-suggest.service';
import { MarketingPostImageResponseDto } from '../dtos/response/marketing-post.image.response.dto';
import { MarketingPostImageService } from '../services/marketing-post-image.service';
import { MARKETING_POST_IMAGE_MAX_BYTES } from '../constants/marketing-post.constant';
import { MarketingPostVariantService } from '../services/marketing-post-variant.service';
import { MarketingPostService } from '../services/marketing-post.service';
import { toMarketingPostSave } from '../utils/marketing-post-save.util';

/** Bài đăng: write a post once, post it to the shop's channels now or later. */
@ApiTags('modules.workspace.marketingPost')
@FeatureFlagProtected(ENUM_FEATURE_FLAG.MARKETING)
@Controller({ version: '1', path: '/:workspace/marketing/posts' })
export class MarketingPostWorkspaceController {
    constructor(
        private readonly postService: MarketingPostService,
        private readonly variantService: MarketingPostVariantService,
        private readonly paginationService: PaginationService,
        private readonly activityService: ActivityService,
        private readonly suggestService: MarketingPostSuggestService,
        private readonly imageService: MarketingPostImageService
    ) {}

    @MarketingPostCreateDoc()
    @Response('marketingPost.create')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.CREATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/')
    async create(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        @Body() body: MarketingPostSaveRequestDto
    ): Promise<IResponse<MarketingPostGetResponseDto>> {
        const post = await this.postService.create(
            workspace.id,
            toMarketingPostSave(body),
            user.id
        );
        await this.log(user, workspace, ENUM_ACTIVITY_ACTION.CREATE, post);
        return { data: await this.postService.mapGet(post) };
    }

    @MarketingPostImageDoc()
    @Response('marketingPost.image')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.CREATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/images')
    @UseInterceptors(
        FileInterceptor('file', {
            storage: multer.memoryStorage(),
            // One byte over, so the service names a too-big file, not multer.
            limits: { fileSize: MARKETING_POST_IMAGE_MAX_BYTES + 1, files: 1 },
        })
    )
    async image(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @UploadedFile() file?: Express.Multer.File
    ): Promise<IResponse<MarketingPostImageResponseDto>> {
        if (!file) {
            throw new UnprocessableEntityException({
                statusCode: 422,
                message: 'marketingPost.error.imageNotSupported',
            });
        }
        return {
            data: { url: await this.imageService.save(workspace.id, file) },
        };
    }

    @MarketingPostVariantsDoc()
    @Response('marketingPost.variants')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.CREATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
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

    @MarketingPostOccasionDoc()
    @Response('marketingPost.occasion')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.CREATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/occasion')
    async occasion(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Body() body: MarketingPostOccasionRequestDto
    ): Promise<IResponse<MarketingPostGetResponseDto>> {
        const post = await this.suggestService.writeForOccasion(
            workspace.id,
            workspace.name,
            body
        );
        return { data: await this.postService.mapGet(post) };
    }

    @MarketingPostSuggestSettingsGetDoc()
    @Response('marketingPost.suggestSettings.get')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/suggest-settings')
    async getSuggestSettings(
        @WorkspacePayload() workspace: WorkspaceEntity
    ): Promise<IResponse<MarketingPostSuggestSettingsResponseDto>> {
        return { data: await this.suggestService.getSettings(workspace.id) };
    }

    @MarketingPostSuggestSettingsUpdateDoc()
    @Response('marketingPost.suggestSettings.update')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Put('/suggest-settings')
    async updateSuggestSettings(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        @Body() body: MarketingPostSuggestSettingsRequestDto
    ): Promise<IResponse<MarketingPostSuggestSettingsResponseDto>> {
        const data = await this.suggestService.updateSettings(
            workspace.id,
            body
        );
        await this.activityService.createByUserWithWorkspace(user, workspace, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.MARKETING,
            metadata: { kind: 'postSuggestSettings', enabled: data.enabled },
        });
        return { data };
    }

    @MarketingPostListDoc()
    @ResponsePaging('marketingPost.list')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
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
        // The calendar asks for one week or month at a time.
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

    @MarketingPostCountsDoc()
    @Response('marketingPost.counts')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/counts')
    async counts(
        @WorkspacePayload() workspace: WorkspaceEntity
    ): Promise<IResponse<MarketingPostCountsResponseDto>> {
        return { data: await this.postService.counts(workspace.id) };
    }

    @MarketingPostGetDoc()
    @Response('marketingPost.get')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get(`/:${MARKETING_POST_PARAM}`)
    async get(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param(MARKETING_POST_PARAM) id: string
    ): Promise<IResponse<MarketingPostGetResponseDto>> {
        const post = await this.postService.findOneOrFail(id, workspace.id);
        return { data: await this.postService.mapGet(post) };
    }

    @MarketingPostUpdateDoc()
    @Response('marketingPost.update')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Put(`/:${MARKETING_POST_PARAM}`)
    async update(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        @Param(MARKETING_POST_PARAM) id: string,
        @Body() body: MarketingPostSaveRequestDto
    ): Promise<IResponse<MarketingPostGetResponseDto>> {
        const post = await this.postService.update(
            id,
            workspace.id,
            toMarketingPostSave(body),
            user.id
        );
        await this.log(user, workspace, ENUM_ACTIVITY_ACTION.UPDATE, post);
        return { data: await this.postService.mapGet(post) };
    }

    @MarketingPostRetryDoc()
    @Response('marketingPost.retry')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post(`/:${MARKETING_POST_PARAM}/retry`)
    async retry(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        @Param(MARKETING_POST_PARAM) id: string
    ): Promise<IResponse<MarketingPostGetResponseDto>> {
        const post = await this.postService.retry(id, workspace.id);
        await this.log(user, workspace, ENUM_ACTIVITY_ACTION.UPDATE, post);
        return { data: await this.postService.mapGet(post) };
    }

    @MarketingPostDeleteDoc()
    @Response('marketingPost.delete')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.DELETE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Delete(`/:${MARKETING_POST_PARAM}`)
    async remove(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        @Param(MARKETING_POST_PARAM) id: string
    ): Promise<IResponse> {
        const post = await this.postService.findOneOrFail(id, workspace.id);
        await this.postService.remove(id, workspace.id);
        await this.log(user, workspace, ENUM_ACTIVITY_ACTION.DELETE, post);
        return {};
    }

    private log(
        user: UserEntity,
        workspace: WorkspaceEntity,
        action: ENUM_ACTIVITY_ACTION,
        post: MarketingPostEntity
    ) {
        return this.activityService.createByUserWithWorkspace(user, workspace, {
            action,
            subject: ENUM_POLICY_SUBJECT.MARKETING,
            metadata: {
                id: post.id,
                kind: 'post',
                text: post.text.slice(0, 80),
                status: post.status,
            },
        });
    }
}
