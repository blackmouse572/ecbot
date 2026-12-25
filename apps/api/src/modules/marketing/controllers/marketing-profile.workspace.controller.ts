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
import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'src/common/response/decorators/response.decorator';
import { IResponse } from 'src/common/response/interfaces/response.interface';
import {
    MarketingProfileDraftDoc,
    MarketingProfileGetDoc,
    MarketingProfileOccasionsDoc,
    MarketingProfileUpdateDoc,
} from '../docs/marketing-profile.doc';
import { MarketingProfileDraftRequestDto } from '../dtos/request/marketing-profile.draft.request.dto';
import { MarketingProfileUpdateRequestDto } from '../dtos/request/marketing-profile.update.request.dto';
import { MarketingOccasionResponseDto } from '../dtos/response/marketing-occasion.response.dto';
import { MarketingProfileGetResponseDto } from '../dtos/response/marketing-profile.get.response.dto';
import { MarketingProfileDraftService } from '../services/marketing-profile-draft.service';
import { MarketingProfileService } from '../services/marketing-profile.service';

@ApiTags('modules.workspace.marketingProfile')
@FeatureFlagProtected(ENUM_FEATURE_FLAG.MARKETING)
@Controller({ version: '1', path: '/:workspace/marketing/profile' })
export class MarketingProfileWorkspaceController {
    constructor(
        private readonly profileService: MarketingProfileService,
        private readonly draftService: MarketingProfileDraftService,
        private readonly activityService: ActivityService
    ) {}

    @MarketingProfileGetDoc()
    @Response('marketingProfile.get')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/')
    async get(
        @WorkspacePayload() workspace: WorkspaceEntity
    ): Promise<IResponse<MarketingProfileGetResponseDto>> {
        return { data: await this.profileService.get(workspace.id) };
    }

    @MarketingProfileUpdateDoc()
    @Response('marketingProfile.update')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Patch('/')
    async update(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        @Body() body: MarketingProfileUpdateRequestDto
    ): Promise<IResponse<MarketingProfileGetResponseDto>> {
        const data = await this.profileService.update(workspace.id, body);
        await this.activityService.createByUserWithWorkspace(user, workspace, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.MARKETING,
            metadata: { marketingProfile: Object.keys(body) },
        });
        return { data };
    }

    @MarketingProfileOccasionsDoc()
    @Response('marketingProfile.occasions')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/occasions')
    async occasions(
        @WorkspacePayload() workspace: WorkspaceEntity
    ): Promise<IResponse<MarketingOccasionResponseDto[]>> {
        return { data: await this.profileService.occasions(workspace.id) };
    }

    @MarketingProfileDraftDoc()
    @Response('marketingProfile.draft')
    @WorkspacePolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/draft')
    async draft(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        @Body() body: MarketingProfileDraftRequestDto
    ): Promise<IResponse<MarketingProfileGetResponseDto>> {
        return {
            data: await this.draftService.start(workspace, user.id, body),
        };
    }
}
