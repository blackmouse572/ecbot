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
    AccountKakaoSkillDoc,
    AccountProvisionKakaoDoc,
} from '../docs/account.doc';
import { AccountProvisionKakaoRequestDto } from '../dtos/request/account.provision-kakao.request.dto';
import { AccountKakaoSkillResponseDto } from '../dtos/response/account.kakao-skill.response.dto';
import { ENUM_ACCOUNT_TYPE } from '../enums/account.enum';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '../enums/account.status-code.enum';
import { AccountEntity } from '../repository/entities/account.entity';
import { AccountProvisionService } from '../services/account-provision.service';
import { AccountService } from '../services/account.service';

/** Creates KakaoTalk channels and shows their skill URL. */
@ApiTags('modules.shared.account')
@Controller({
    version: '1',
    path: '/:workspace/account',
})
export class AccountKakaoController {
    constructor(
        private readonly accountService: AccountService,
        private readonly accountProvisionService: AccountProvisionService,
        private readonly activityService: ActivityService
    ) {}

    @AccountProvisionKakaoDoc()
    @Response('account.provisionKakao')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.CREATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/provision/kakao')
    async provisionKakao(
        @Param('workspace') workspaceId: string,
        @Body() body: AccountProvisionKakaoRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<AccountKakaoSkillResponseDto>> {
        const { account } = await this.accountProvisionService.provisionKakao({
            workspaceId,
            name: body.name,
            actionBy: user.id,
        });

        await this.activityService.createByUser(user, {
            action: ENUM_ACTIVITY_ACTION.CREATE,
            subject: ENUM_POLICY_SUBJECT.ACCOUNT,
            metadata: {
                accountId: account.id,
                type: ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL,
                name: body.name,
            },
        });

        return { data: this.accountProvisionService.kakaoSkillUrl(account) };
    }

    @AccountKakaoSkillDoc()
    @Response('account.kakaoSkill')
    @WorkspaceScopedProtected({
        action: [ENUM_POLICY_ACTION.UPDATE],
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/:accountId/kakao/skill-url')
    async kakaoSkill(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('accountId') accountId: string
    ): Promise<IResponse<AccountKakaoSkillResponseDto>> {
        const account = await this.findOwnedAccount(
            accountId,
            workspace.id,
            ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL
        );
        return { data: this.accountProvisionService.kakaoSkillUrl(account) };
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
