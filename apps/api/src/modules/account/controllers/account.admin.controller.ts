import {
    BadRequestException,
    Body,
    Controller,
    Get,
    NotFoundException,
    Param,
    Patch,
    Post,
    Put,
    Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ENUM_APP_STATUS_CODE_ERROR } from 'src/app/enums/app.status-code.enum';
import { DATABASE_AUDIT_POPULATE } from 'src/common/database/constants/database.constant';
import { DatabaseIdResponseDto } from 'src/common/database/dtos/response/database.id.response.dto';
import { PaginationQuery } from 'src/common/pagination/decorators/pagination.decorator';
import { PaginationListDto } from 'src/common/pagination/dtos/pagination.list.dto';
import { PaginationService } from 'src/common/pagination/services/pagination.service';
import {
    Response,
    ResponsePaging,
} from 'src/common/response/decorators/response.decorator';
import {
    IResponse,
    IResponsePaging,
} from 'src/common/response/interfaces/response.interface';
import { BatchIdsRequestDto } from '@app/common/batch/dtos/batch.request.dto';
import { BatchResultResponseDto } from '@app/common/batch/dtos/batch.response.dto';
import { runBatch } from '@app/common/batch/utils/run-batch.util';
import { ENUM_ACTIVITY_ACTION } from '@app/modules/activity/enums/activity.enum';
import { ActivityService } from '@app/modules/activity/services/activity.service';
import { UserParsePipe } from '@app/modules/user/pipes/user.parse.pipe';
import { UserEntity } from '@app/modules/user/repository/entities/user.entity';
import { UserProtected } from 'src/modules/user/decorators/user.decorator';
import { ApiKeyProtected } from 'src/modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessProtected,
    AuthJwtPayload,
} from 'src/modules/auth/decorators/auth.jwt.decorator';
import {
    PolicyAbilityProtected,
    PolicyRoleProtected,
} from 'src/modules/policy/decorators/policy.decorator';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from 'src/modules/policy/enums/policy.enum';
import { ACCOUNT_SEARCHABLE_FIELDS } from '../constants/account.list.constant';
import {
    AccountAdminBatchDeleteDoc,
    AccountAdminBatchRestoreDoc,
    AccountAdminBatchStatusDoc,
    AccountAdminCreateDoc,
    AccountAdminGetDoc,
    AccountAdminListDoc,
    AccountAdminUpdateDoc,
    AccountAdminUpdateStatusDoc,
} from '../docs/account.admin.doc';
import { AccountBatchStatusRequestDto } from '../dtos/request/account.batch-status.request.dto';
import { AccountCreateRequestDto } from '../dtos/request/account.create.request.dto';
import {
    AccountAdminListQueryDto,
    accountListFilter,
} from '../dtos/request/account.list.request.dto';
import { AccountUpdateStatusRequestDto } from '../dtos/request/account.update-status.request.dto';
import { AccountUpdateRequestDto } from '../dtos/request/account.update.request.dto';
import { AccountGetDetailResponseDto } from '../dtos/response/account.detail.response.dto';
import { AccountListResponseDto } from '../dtos/response/account.list.response.dto';
import { ENUM_ACCOUNT_TYPE } from '../enums/account.enum';
import { AccountEntity } from '../repository/entities/account.entity';
import { AccountRestoreService } from '../services/account-restore.service';
import { AccountService } from '../services/account.service';

@ApiTags('modules.admin.account')
@Controller({
    version: '1',
    path: '/account',
})
export class AccountAdminController {
    constructor(
        private readonly paginationService: PaginationService,
        private readonly accountService: AccountService,
        private readonly accountRestoreService: AccountRestoreService,
        private readonly activityService: ActivityService
    ) {}

    @AccountAdminListDoc()
    @ResponsePaging('account.list')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/list')
    async list(
        @PaginationQuery({
            availableSearch: ACCOUNT_SEARCHABLE_FIELDS,
        })
        { _search, _limit, _offset, _order }: PaginationListDto,
        @Query() query: AccountAdminListQueryDto = {}
    ): Promise<IResponsePaging<AccountListResponseDto>> {
        // Admin reads are cross-tenant: the workspace is one more filter
        // rather than a boundary taken from the route.
        const { workspace } = query;
        const find: Record<string, any> = {
            ..._search,
            ...accountListFilter(query),
            ...(workspace && { workspace }),
            // Unlinked channels are soft-deleted; they are gone for admins too.
            deletedAt: null,
        };
        const accounts: AccountEntity[] = await this.accountService.findAll(
            find,
            {
                paging: {
                    limit: _limit,
                    offset: _offset,
                },
                order: _order,
            }
        );
        const total: number = await this.accountService.getTotal(find);
        const totalPage: number = this.paginationService.totalPage(
            total,
            _limit
        );
        const mapped = this.accountService.mapList(accounts);
        return {
            _pagination: { total, totalPage },
            data: mapped,
        };
    }

    @AccountAdminGetDoc()
    @Response('account.get')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/get/:accountId')
    async get(
        @Param('accountId') accountId: string
    ): Promise<IResponse<AccountGetDetailResponseDto>> {
        const account = await this.accountService.findOneByIdOrSlug(accountId, {
            populate: DATABASE_AUDIT_POPULATE,
        });
        if (!account) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'account.get.notFound',
            });
        }

        // mapDetail exposes only the DTO's fields, nested users included, so
        // the populated users' password hash and salt stay out.
        return { data: this.accountService.mapDetail(account) };
    }

    @AccountAdminCreateDoc()
    @Response('account.create')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.CREATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/create')
    async create(
        @Body() body: AccountCreateRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<DatabaseIdResponseDto>> {
        // TODO: Validate workspaceId exists and user has permission to create account in this workspace
        const account = await this.accountService.create({
            ...body,
            addedBy: user.id,
        });

        await this.recordActivity(user, ENUM_ACTIVITY_ACTION.CREATE, account);

        return {
            data: {
                id: account.id,
            },
        };
    }

    @AccountAdminUpdateDoc()
    @Response('account.update')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.UPDATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Patch('/update/:accountId')
    async update(
        @Param('accountId') accountId: string,
        @Body() body: AccountUpdateRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<void> {
        const account = await this.accountService.findOneByIdOrSlug(accountId);
        await this.accountService.update(account, body);

        await this.recordActivity(user, ENUM_ACTIVITY_ACTION.UPDATE, account);
    }

    @AccountAdminUpdateStatusDoc()
    @Response('account.updateStatus')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.USER,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.UPDATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Put('/update/:accountId/status')
    async updateStatus(
        @Param('accountId') accountId: string,
        @Body() { status }: AccountUpdateStatusRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<void>> {
        const account = await this.accountService.findOneByIdOrSlug(accountId);
        await this.accountService.updateStatus(account, { status });

        await this.recordActivity(user, ENUM_ACTIVITY_ACTION.UPDATE, account);

        // The message reads "… is now active/blocked".
        return {
            _metadata: {
                customProperty: {
                    messageProperties: {
                        status: status.toLowerCase(),
                    },
                },
            },
        };
    }

    @AccountAdminBatchStatusDoc()
    @Response('account.batchStatus')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.UPDATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/batch/status')
    async batchStatus(
        @Body() { ids, status }: AccountBatchStatusRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<BatchResultResponseDto>> {
        const data = await runBatch(ids, async accountId => {
            const account = await this.findOrThrow(accountId);
            // Already there is what the admin asked for, not a conflict.
            if (account.status === status) return;

            await this.accountService.updateStatus(account, { status });
            await this.recordActivity(
                user,
                ENUM_ACTIVITY_ACTION.UPDATE,
                account
            );
        });

        return { data };
    }

    @AccountAdminBatchDeleteDoc()
    @Response('account.batchDeleteSync')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.DELETE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/batch/delete')
    async batchDelete(
        @Body() { ids }: BatchIdsRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<BatchResultResponseDto>> {
        const accounts = new Map<string, AccountEntity>();

        for (const accountId of ids) {
            const account = await this.accountService.findOneByIdOrSlug(
                accountId,
                // `keep` snapshots the hidden login; the relation is lazy.
                { populate: ['account'] }
            );

            if (account) accounts.set(accountId, account);
        }

        // A login is refused: its Pages would stay linked under a deleted
        // parent. It still goes away with its last Page, so Pages run first
        // and a login removed that way counts as done.
        const isLogin = (accountId: string) =>
            accounts.get(accountId)?.type ===
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT;
        const ordered = [
            ...ids.filter(id => !isLogin(id)),
            ...ids.filter(isLogin),
        ];

        // Each channel is unlinked in its own workspace: conversations go,
        // customers and orders stay.
        const data = await this.accountService.unlinkAccounts(
            ordered,
            async accountId => {
                const account = accounts.get(accountId);

                if (!account) {
                    throw new NotFoundException({
                        statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                        message: 'account.error.notFound',
                    });
                }

                if (isLogin(accountId)) {
                    throw new BadRequestException({
                        statusCode: ENUM_APP_STATUS_CODE_ERROR.UNKNOWN,
                        message: 'account.error.loginNotDeletable',
                    });
                }

                // Credentials are cleared on delete: keep them for Undo.
                await this.accountRestoreService.keep(account);

                return account.workspace.id;
            },
            user.id,
            async removed => {
                for (const accountId of removed) {
                    // A login removed with its last Page is not in `accounts`;
                    // its Page holds it (populated above).
                    const account =
                        accounts.get(accountId) ??
                        [...accounts.values()].find(
                            page => page.account?.id === accountId
                        )?.account;

                    if (!account) continue;

                    try {
                        await this.recordActivity(
                            user,
                            ENUM_ACTIVITY_ACTION.DELETE,
                            account
                        );
                    } catch {
                        // The unlink is committed; a failed audit row must
                        // not report this id as failed.
                    }
                }
            }
        );

        return { data };
    }

    @AccountAdminBatchRestoreDoc()
    @Response('account.batchRestore')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.UPDATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/batch/restore')
    async batchRestore(
        @Body() { ids }: BatchIdsRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<BatchResultResponseDto>> {
        const data = await runBatch(ids, async accountId => {
            const account = await this.accountRestoreService.restore(accountId);
            await this.recordActivity(
                user,
                ENUM_ACTIVITY_ACTION.UPDATE,
                account
            );
        });

        return { data };
    }

    private async findOrThrow(accountId: string): Promise<AccountEntity> {
        const account = await this.accountService.findOneByIdOrSlug(accountId);

        if (!account) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'account.error.notFound',
            });
        }

        return account;
    }

    private async recordActivity(
        user: UserEntity,
        action: ENUM_ACTIVITY_ACTION,
        account: AccountEntity
    ): Promise<void> {
        await this.activityService.createByUser(user, {
            action,
            subject: ENUM_POLICY_SUBJECT.ACCOUNT,
            metadata: {
                id: account.id,
                name: account.name,
            },
        });
    }
}
