import { ANALYTICS_RANGE_DAYS } from '@app/modules/analytics/constants/analytics.constant';
import { IResponse } from '@app/common/response/interfaces/response.interface';
import { ClientCredentialProtected } from '@app/modules/client-credential/decorators/client-credential.decorator';
import { FeatureFlagProtected } from '@app/modules/feature-flag/decorators/feature-flag.decorator';
import { ENUM_FEATURE_FLAG } from '@app/modules/feature-flag/enums/feature-flag.enum';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { WorkspacePayload } from '@app/modules/workspace/decorators/workspace.decorator';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'src/common/response/decorators/response.decorator';
import { MarketingOverviewGetDoc } from '../docs/marketing-overview.workspace.doc';
import { MarketingOverviewRequestDto } from '../dtos/request/marketing-overview.request.dto';
import { MarketingOverviewResponseDto } from '../dtos/response/marketing-overview.response.dto';
import { MarketingOverviewService } from '../services/marketing-overview.service';

// 3rd-party surface of Tiếp thị › Tổng quan; the workspace comes from the credential.
@ApiTags('modules.client.marketingOverview')
@FeatureFlagProtected(ENUM_FEATURE_FLAG.MARKETING)
@Controller('/marketing/overview')
export class MarketingOverviewClientController {
    constructor(private readonly overviewService: MarketingOverviewService) {}

    @MarketingOverviewGetDoc('client')
    @Response('marketingOverview.workspace.get')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @Get('/')
    async get(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Query() { range }: MarketingOverviewRequestDto
    ): Promise<IResponse<MarketingOverviewResponseDto>> {
        return {
            data: await this.overviewService.get(
                workspace.id,
                ANALYTICS_RANGE_DAYS[range]
            ),
        };
    }
}
