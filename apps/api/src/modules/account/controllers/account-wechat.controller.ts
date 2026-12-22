import { IResponse } from '@app/common/response/interfaces/response.interface';
import { ENUM_ACTIVITY_ACTION } from '@app/modules/activity/enums/activity.enum';
import { ActivityService } from '@app/modules/activity/services/activity.service';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { UserProtected } from '@app/modules/user/decorators/user.decorator';
import { UserParsePipe } from '@app/modules/user/pipes/user.parse.pipe';
import { UserEntity } from '@app/modules/user/repository/entities/user.entity';
import {
    WorkspacePayload,
    WorkspaceScopedProtected,
} from '@app/modules/workspace/decorators/workspace.decorator';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import {
    Body,
    Controller,
    Get,
    NotFoundException,
    Param,
    Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'src/common/response/decorators/response.decorator';
import { ApiKeyProtected } from 'src/modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessProtected,
    AuthJwtPayload,
} from 'src/modules/auth/decorators/auth.jwt.decorator';
import {
    AccountProvisionWechatDoc,
    AccountWechatServerConfigDoc,
    AccountWechatSetupDoc,
} from '../docs/account.doc';
import { AccountProvisionWechatRequestDto } from '../dtos/request/account.provision-wechat.request.dto';
import { AccountWechatServerConfigResponseDto } from '../dtos/response/account.wechat-server-config.response.dto';
import { AccountWechatSetupResponseDto } from '../dtos/response/account.wechat-setup.response.dto';
import { ENUM_ACCOUNT_TYPE } from '../enums/account.enum';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '../enums/account.status-code.enum';
import { AccountEntity } from '../repository/entities/account.entity';
import { AccountProvisionService } from '../services/account-provision.service';
import { AccountService } from '../services/account.service';

/** Connects WeChat Official Accounts and shows their server settings. */
@ApiTags('modules.shared.account')
@Controller({
    version: '1',
    path: '/:workspace/account',
})
export class AccountWechatController {
    constructor(
        private readonly accountService: AccountService,
        private readonly accountProvisionService: AccountProvisionService,
        private readonly activityService: ActivityService
    ) {}

    @AccountWechatSetupDoc()
    @Response('account.wechatSetup')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.CREATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/wechat/setup')
    async wechatSetup(): Promise<IResponse<AccountWechatSetupResponseDto>> {
        return {
            data: {
                egressIps: this.accountProvisionService.wechatEgressIps(),
            },
        };
    }

    @AccountProvisionWechatDoc()
    @Response('account.provisionWechat')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.CREATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/provision/wechat')
    async provisionWechat(
        @Param('workspace') workspaceId: string,
        @Body() body: AccountProvisionWechatRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<AccountWechatServerConfigResponseDto>> {
        const { account } = await this.accountProvisionService.provisionWechat({
            workspaceId,
            name: body.name,
            appId: body.appId,
            appSecret: body.appSecret,
            encodingAesKey: body.encodingAesKey,
            actionBy: user.id,
        });

        await this.activityService.createByUser(user, {
            action: ENUM_ACTIVITY_ACTION.CREATE,
            subject: ENUM_POLICY_SUBJECT.ACCOUNT,
            metadata: {
                accountId: account.id,
                type: ENUM_ACCOUNT_TYPE.WECHAT_OA,
                name: body.name,
            },
        });

        return {
            data: this.accountProvisionService.wechatServerConfig(account),
        };
    }

    @AccountWechatServerConfigDoc()
    @Response('account.wechatServerConfig')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.UPDATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/:accountId/wechat/server-config')
    async wechatServerConfig(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('accountId') accountId: string
    ): Promise<IResponse<AccountWechatServerConfigResponseDto>> {
        const account = await this.findOwnedAccount(
            accountId,
            workspace.id,
            ENUM_ACCOUNT_TYPE.WECHAT_OA
        );
        return {
            data: this.accountProvisionService.wechatServerConfig(account),
        };
    }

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
