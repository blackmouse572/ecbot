import { AccountChooseTelegramPostChatRequestDto } from '../dtos/request/account.choose-telegram-post-chat.request.dto';
import { AccountTelegramChannelService } from '../services/account-telegram-channel.service';
import { AccountChannelQuotaService } from '../services/account-channel-quota.service';
import { AccountLinkPickService } from '../services/account-link-pick.service';
import { IAccountEntityWithPages } from '../interfaces/account.interface';
import { AccountChannelQuotaResponseDto } from '../dtos/response/account.channel-quota.response.dto';
import { DATABASE_AUDIT_POPULATE } from 'src/common/database/constants/database.constant';
import { BatchIdsRequestDto } from '@app/common/batch/dtos/batch.request.dto';
import { BatchResultResponseDto } from '@app/common/batch/dtos/batch.response.dto';
import { PaginationQuery } from '@app/common/pagination/decorators/pagination.decorator';
import { PaginationListDto } from '@app/common/pagination/dtos/pagination.list.dto';
import { PaginationService } from '@app/common/pagination/services/pagination.service';
import {
    IResponse,
    IResponsePaging,
} from '@app/common/response/interfaces/response.interface';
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
    WorkspaceScopedProtected,
} from '@app/modules/workspace/decorators/workspace.decorator';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import {
    Body,
    ConflictException,
    Controller,
    Delete,
    Get,
    NotFoundException,
    Param,
    Post,
    Put,
    Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
    Response,
    ResponsePaging,
} from 'src/common/response/decorators/response.decorator';
import { ApiKeyProtected } from 'src/modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessProtected,
    AuthJwtPayload,
} from 'src/modules/auth/decorators/auth.jwt.decorator';
import { ACCOUNT_SEARCHABLE_FIELDS } from '../constants/account.list.constant';
import { AccountChatbotQueryFilter } from '../decorator/account.filter.decorator';
import { WebsiteWidgetConfig } from '../interfaces/account-config.interface';
import {
    AccountBatchDeleteSyncDoc,
    AccountChannelQuotaDoc,
    AccountGetDoc,
    AccountLinkConfirmDoc,
    AccountLinkDoc,
    AccountLinkPreviewDoc,
    AccountListDoc,
    AccountListUnlinkedDoc,
    AccountProvisionApiChannelDoc,
    AccountProvisionWebsiteWidgetDoc,
    AccountRotateApiChannelSecretDoc,
    AccountUpdateAllowedOriginsDoc,
    AccountUpdateRepliesPausedDoc,
    AccountChooseTelegramPostChatDoc,
    AccountUpdateCallbackUrlDoc,
    DeleteSyncAccountDoc,
} from '../docs/account.doc';
import { AccountLinkRequestDto } from '../dtos/request/account.link.request.dto';
import { AccountLinkPreviewRequestDto } from '../dtos/request/account.link-preview.request.dto';
import { AccountLinkConfirmRequestDto } from '../dtos/request/account.link-confirm.request.dto';
import { AccountProvisionApiChannelRequestDto } from '../dtos/request/account.provision-api-channel.request.dto';
import { AccountProvisionApiChannelResponseDto } from '../dtos/response/account.provision-api-channel.response.dto';
import { AccountProvisionWebsiteWidgetRequestDto } from '../dtos/request/account.provision-website-widget.request.dto';
import { AccountProvisionWebsiteWidgetResponseDto } from '../dtos/response/account.provision-website-widget.response.dto';
import { AccountUpdateCallbackUrlRequestDto } from '../dtos/request/account.update-callback-url.request.dto';
import { AccountUpdateCallbackUrlResponseDto } from '../dtos/response/account.update-callback-url.response.dto';
import { AccountUpdateRepliesPausedRequestDto } from '../dtos/request/account.update-replies-paused.request.dto';
import { AccountUpdateAllowedOriginsRequestDto } from '../dtos/request/account.update-allowed-origins.request.dto';
import { AccountUpdateAllowedOriginsResponseDto } from '../dtos/response/account.update-allowed-origins.response.dto';
import {
    AccountListQueryDto,
    accountListFilter,
} from '../dtos/request/account.list.request.dto';
import { AccountGetDetailResponseDto } from '../dtos/response/account.detail.response.dto';
import { AccountLinkResponseDto } from '../dtos/response/account.link.response.dto';
import { AccountLinkPreviewResponseDto } from '../dtos/response/account.link-preview.response.dto';
import { AccountListResponseDto } from '../dtos/response/account.list.response.dto';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '../enums/account.status-code.enum';
import { AccountEntity } from '../repository/entities/account.entity';
import { AccountService } from '../services/account.service';
import { AccountProvisionService } from '../services/account-provision.service';
import { ActivityService } from '@app/modules/activity/services/activity.service';
import { ENUM_ACTIVITY_ACTION } from '@app/modules/activity/enums/activity.enum';
import { ENUM_ACCOUNT_TYPE } from '../enums/account.enum';

@ApiTags('modules.shared.account')
@Controller({
    version: '1',
    path: '/:workspace/account',
})
export class AccountController {
    constructor(
        private readonly accountService: AccountService,
        private readonly accountProvisionService: AccountProvisionService,
        private readonly activityService: ActivityService,
        private readonly paginationService: PaginationService,
        private readonly telegramChannelService: AccountTelegramChannelService,
        private readonly channelQuotaService: AccountChannelQuotaService,
        private readonly linkPickService: AccountLinkPickService
    ) {}

    @AccountListDoc()
    @ResponsePaging('account.list')
    @WorkspacePolicyAbilityProtected({
        action: [ENUM_POLICY_ACTION.READ],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/')
    async list(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @PaginationQuery({
            availableSearch: ACCOUNT_SEARCHABLE_FIELDS,
        })
        { _search, _limit, _offset, _order }: PaginationListDto,
        @Query() query: AccountListQueryDto = {},
        @AccountChatbotQueryFilter() chatbotExclusion: Record<string, any> = {}
    ): Promise<IResponsePaging<AccountListResponseDto>> {
        // Unlinking an account that still had conversation history only
        // soft-deletes it, so the list has to skip deleted rows itself.
        const find: Record<string, any> = {
            workspace: workspace.id,
            deletedAt: null,
            ..._search,
            ...chatbotExclusion,
            ...accountListFilter(query),
        };
        const accounts: AccountEntity[] = await this.accountService.findAll(
            find,
            {
                paging: {
                    limit: _limit,
                    offset: _offset,
                },
                order: _order,
                populate: [...DATABASE_AUDIT_POPULATE, 'chatbot'],
            }
        );
        const total: number = await this.accountService.getTotal(find);
        const totalPage: number = this.paginationService.totalPage(
            total,
            _limit
        );
        const historyImports = await this.accountService.findHistoryImports(
            accounts.map(a => a.id)
        );
        const mapped = this.accountService.mapList(accounts, historyImports);
        return {
            _pagination: { total, totalPage },
            data: mapped,
        };
    }

    @AccountListUnlinkedDoc()
    @ResponsePaging('account.list')
    @WorkspacePolicyAbilityProtected({
        action: [ENUM_POLICY_ACTION.READ],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/unlinked')
    async findUnlinkedAccounts(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @PaginationQuery({
            availableSearch: ACCOUNT_SEARCHABLE_FIELDS,
        })
        { _limit, _offset, _order }: PaginationListDto
    ): Promise<IResponsePaging<AccountListResponseDto>> {
        // Accounts no chatbot in this workspace has claimed yet.
        const accounts =
            await this.accountService.findAccountsNotBelongingToAnyChatbot(
                workspace.id,
                {
                    paging: {
                        limit: _limit,
                        offset: _offset,
                    },
                    order: _order,
                }
            );

        const total = accounts.length;
        const totalPage: number = this.paginationService.totalPage(
            total,
            _limit
        );

        return {
            _pagination: { total, totalPage },
            data: this.accountService.mapList(accounts),
        };
    }

    // Declared before '/:accountId', which would otherwise match it.
    @AccountChannelQuotaDoc()
    @Response('account.channelQuota')
    @WorkspacePolicyAbilityProtected({
        action: [ENUM_POLICY_ACTION.READ],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/channel-quota')
    async getChannelQuota(
        @WorkspacePayload() workspace: WorkspaceEntity
    ): Promise<IResponse<AccountChannelQuotaResponseDto>> {
        return {
            data: await this.channelQuotaService.getQuota(workspace.id),
        };
    }

    @AccountGetDoc()
    @Response('account.get.detail')
    @WorkspacePolicyAbilityProtected({
        action: [ENUM_POLICY_ACTION.READ],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/:accountId')
    async getDetail(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('accountId') accountId: string
    ): Promise<IResponse<AccountGetDetailResponseDto>> {
        // Scoped by workspace so one tenant cannot read another's account.
        const account = await this.accountService.findOneByIdOrSlug(
            accountId,
            {
                populate: DATABASE_AUDIT_POPULATE,
            },
            workspace.id
        );
        if (!account) {
            throw new ConflictException({
                statusCode: ENUM_ACCOUNT_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'account.error.notFound',
            });
        }

        const responseData = this.accountService.mapDetail(
            account,
            await this.accountService.findHistoryImport(account.id)
        );
        return {
            data: responseData,
        };
    }

    @AccountProvisionApiChannelDoc()
    @Response('account.provisionApiChannel')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.CREATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/provision/api-channel')
    async provisionApiChannel(
        @Param('workspace') workspaceId: string,
        @Body() body: AccountProvisionApiChannelRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<AccountProvisionApiChannelResponseDto>> {
        const { account, accountKey, signingSecret } =
            await this.accountProvisionService.provisionApiChannel({
                workspaceId,
                name: body.name,
                callbackUrl: body.callbackUrl,
                actionBy: user.id,
            });

        await this.activityService.createByUser(user, {
            action: ENUM_ACTIVITY_ACTION.CREATE,
            subject: ENUM_POLICY_SUBJECT.ACCOUNT,
            metadata: {
                accountId: account.id,
                type: ENUM_ACCOUNT_TYPE.API_CHANNEL,
                name: body.name,
            },
        });

        return {
            data: {
                id: account.id,
                accountKey,
                signingSecret,
                callbackUrl: body.callbackUrl,
            },
        };
    }

    @AccountRotateApiChannelSecretDoc()
    @Response('account.rotateApiChannelSecret')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.UPDATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/:accountId/api-channel/rotate-secret')
    async rotateApiChannelSecret(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('accountId') accountId: string,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<AccountProvisionApiChannelResponseDto>> {
        const account = await this.findOwnedAccount(
            accountId,
            workspace.id,
            ENUM_ACCOUNT_TYPE.API_CHANNEL
        );

        const { signingSecret } =
            await this.accountProvisionService.rotateApiChannelSecret(
                account,
                user.id
            );

        await this.activityService.createByUser(user, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.ACCOUNT,
            metadata: { accountId: account.id, rotated: 'signingSecret' },
        });

        return {
            data: {
                id: account.id,
                accountKey: account.externalId,
                signingSecret,
                callbackUrl: (account.config as { callbackUrl: string })
                    .callbackUrl,
            },
        };
    }

    @AccountProvisionWebsiteWidgetDoc()
    @Response('account.provisionWebsiteWidget')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.CREATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/provision/website-widget')
    async provisionWebsiteWidget(
        @Param('workspace') workspaceId: string,
        @Body() body: AccountProvisionWebsiteWidgetRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<AccountProvisionWebsiteWidgetResponseDto>> {
        const { account, widgetKey } =
            await this.accountProvisionService.provisionWebsiteWidget({
                workspaceId,
                name: body.name,
                allowedOrigins: body.allowedOrigins,
                theme: body.theme,
                actionBy: user.id,
            });

        await this.activityService.createByUser(user, {
            action: ENUM_ACTIVITY_ACTION.CREATE,
            subject: ENUM_POLICY_SUBJECT.ACCOUNT,
            metadata: {
                accountId: account.id,
                type: ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET,
                name: body.name,
            },
        });

        return {
            data: {
                id: account.id,
                widgetKey,
                allowedOrigins: (account.config as { allowedOrigins: string[] })
                    .allowedOrigins,
            },
        };
    }

    @AccountUpdateCallbackUrlDoc()
    @Response('account.updateCallbackUrl')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.UPDATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/:accountId/api-channel/callback-url')
    async updateCallbackUrl(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('accountId') accountId: string,
        @Body() body: AccountUpdateCallbackUrlRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<AccountUpdateCallbackUrlResponseDto>> {
        const account = await this.findOwnedAccount(
            accountId,
            workspace.id,
            ENUM_ACCOUNT_TYPE.API_CHANNEL
        );

        await this.accountProvisionService.updateCallbackUrl(
            account,
            body.callbackUrl,
            user.id
        );

        await this.activityService.createByUser(user, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.ACCOUNT,
            metadata: { accountId: account.id, updated: 'callbackUrl' },
        });

        return {
            data: {
                id: account.id,
                accountKey: account.externalId,
                callbackUrl: body.callbackUrl,
            },
        };
    }

    @AccountUpdateAllowedOriginsDoc()
    @Response('account.updateAllowedOrigins')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.UPDATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/:accountId/website-widget/allowed-origins')
    async updateAllowedOrigins(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('accountId') accountId: string,
        @Body() body: AccountUpdateAllowedOriginsRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<AccountUpdateAllowedOriginsResponseDto>> {
        const account = await this.findOwnedAccount(
            accountId,
            workspace.id,
            ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET
        );

        await this.accountProvisionService.updateAllowedOrigins(
            account,
            body.allowedOrigins,
            user.id,
            body.privacyPolicyUrl
        );

        await this.activityService.createByUser(user, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.ACCOUNT,
            metadata: { accountId: account.id, updated: 'allowedOrigins' },
        });

        const config = account.config as WebsiteWidgetConfig;
        return {
            data: {
                id: account.id,
                widgetKey: account.externalId,
                allowedOrigins: config.allowedOrigins,
                privacyPolicyUrl: config.privacyPolicyUrl,
            },
        };
    }

    @AccountChooseTelegramPostChatDoc()
    @Response('account.chooseTelegramPostChat')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.UPDATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/:accountId/telegram/post-chat')
    async chooseTelegramPostChat(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('accountId') accountId: string,
        @Body() body: AccountChooseTelegramPostChatRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<AccountGetDetailResponseDto>> {
        const account = await this.findOwnedAccount(
            accountId,
            workspace.id,
            ENUM_ACCOUNT_TYPE.TELEGRAM_BOT
        );

        const updated = await this.telegramChannelService.choose(
            account,
            body.chatId,
            user.id
        );

        await this.activityService.createByUser(user, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.ACCOUNT,
            metadata: {
                accountId: account.id,
                updated: 'telegramPostChat',
                chatId: body.chatId,
            },
        });

        return { data: this.accountService.mapDetail(updated) };
    }

    @AccountUpdateRepliesPausedDoc()
    @Response('account.updateRepliesPaused')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.UPDATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Put('/:accountId/replies-paused')
    async updateRepliesPaused(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('accountId') accountId: string,
        @Body() body: AccountUpdateRepliesPausedRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<AccountGetDetailResponseDto>> {
        const account = await this.accountService.findOne({
            id: accountId,
            workspace: workspace.id,
            deletedAt: null,
        });
        if (!account) {
            throw new NotFoundException({
                statusCode: ENUM_ACCOUNT_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'account.error.notFound',
            });
        }

        const updated = await this.accountService.setRepliesPaused(
            account,
            body.repliesPaused,
            user.id
        );

        await this.activityService.createByUser(user, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.ACCOUNT,
            metadata: {
                accountId: account.id,
                updated: 'repliesPaused',
                repliesPaused: body.repliesPaused,
            },
        });

        return {
            data: this.accountService.mapDetail(
                updated,
                await this.accountService.findHistoryImport(account.id)
            ),
        };
    }

    @AccountLinkDoc()
    @Response('account.link')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.CREATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/link')
    async link(
        @Param('workspace') workspaceId: string,
        @Body() body: AccountLinkRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<AccountLinkResponseDto>> {
        // The linking user both owns the new row and is its actor.
        const linkedBy = user.id;
        const account = await this.accountService.syncAccount(
            body.code,
            body.platform,
            workspaceId,
            linkedBy,
            linkedBy
        );

        return { data: this.toLinkResponse(account) };
    }

    @AccountLinkPreviewDoc()
    @Response('account.linkPreview')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.CREATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/link/preview')
    async linkPreview(
        @Param('workspace') workspaceId: string,
        @Body() body: AccountLinkPreviewRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<AccountLinkPreviewResponseDto>> {
        const data = await this.linkPickService.preview(
            body.code,
            body.platform,
            workspaceId,
            user.id
        );
        return { data };
    }

    @AccountLinkConfirmDoc()
    @Response('account.linkConfirm')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.CREATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/link/confirm')
    async linkConfirm(
        @Param('workspace') workspaceId: string,
        @Body() body: AccountLinkConfirmRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<AccountLinkResponseDto>> {
        const account = await this.linkPickService.confirm(
            body.selectionId,
            body.externalIds,
            workspaceId,
            user.id
        );
        return { data: this.toLinkResponse(account) };
    }

    private toLinkResponse(
        account: IAccountEntityWithPages
    ): AccountLinkResponseDto {
        return {
            id: account.id,
            deleted: account.deleted,
            createdAt: account.createdAt,
            updatedAt: account.updatedAt,
            link: account.link,
            name: account.name,
            slug: account.slug,
            avatar: account.avatar,
            status: account.status,
            repliesPaused: account.repliesPaused,
            type: account.type,
            workspace: account.workspace.id,
            pages: account.pages,
            skippedPages: account.skippedPages ?? [],
            totalCookies: account.cookies?.length || 0,
            totalProxies: account.proxies?.length || 0,
        };
    }

    @AccountBatchDeleteSyncDoc()
    @Response('account.batchDeleteSync')
    @WorkspacePolicyAbilityProtected({
        action: [ENUM_POLICY_ACTION.DELETE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/batch/deleteSync')
    async batchDeleteSync(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Body() { ids }: BatchIdsRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<BatchResultResponseDto>> {
        const data = await this.accountService.unlinkAccounts(
            ids,
            async () => workspace.id,
            user.id,
            removed => this.logUnlinked(user, workspace, removed)
        );

        return { data };
    }

    @DeleteSyncAccountDoc()
    @Response('account.deleteSync')
    @WorkspacePolicyAbilityProtected({
        action: [ENUM_POLICY_ACTION.DELETE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Delete('/deleteSync/:accountId')
    async deleteSync(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('accountId') accountId: string,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<boolean> {
        const removed = await this.accountService.unlinkAccount(
            accountId,
            workspace.id,
            user.id
        );
        if (!removed.length) return false;

        await this.logUnlinked(user, workspace, removed);

        return true;
    }

    /**
     * One feed row per removed channel, including the Facebook login that
     * goes with its last Page. Soft-deleted rows keep their name. The unlink
     * is committed, so a failed audit row must not turn it into a 500 (a
     * retry would 404).
     */
    private async logUnlinked(
        user: UserEntity,
        workspace: WorkspaceEntity,
        removedIds: string[]
    ): Promise<void> {
        try {
            const accounts = await this.accountService.findAll({
                id: { $in: removedIds },
                workspace: workspace.id,
            });

            for (const account of accounts) {
                await this.activityService.createByUserWithWorkspace(
                    user,
                    workspace,
                    {
                        action: ENUM_ACTIVITY_ACTION.DELETE,
                        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
                        metadata: {
                            id: account.id,
                            name: account.name,
                            type: account.type,
                        },
                    }
                );
            }
        } catch {
            // Best effort, see above.
        }
    }

    /**
     * Channel-settings endpoints all start the same way: the account must
     * exist, belong to the caller's workspace, and be of the expected kind —
     * so one tenant can never repoint or rotate another tenant's channel.
     */
    private async findOwnedAccount(
        accountId: string,
        workspaceId: string,
        type: ENUM_ACCOUNT_TYPE
    ): Promise<AccountEntity> {
        const account = await this.accountService.findOne({
            id: accountId,
            workspace: workspaceId,
            type,
        });

        if (!account) {
            throw new NotFoundException({
                statusCode: ENUM_ACCOUNT_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'account.error.notFound',
            });
        }

        return account;
    }
}
