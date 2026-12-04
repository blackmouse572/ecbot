import { CustomerGetResponseDto } from '@app/modules/customer/dtos/response/customer.get.response.dto';
import { CustomerMarketingService } from '@app/modules/customer/services/customer-marketing.service';
import { CustomerService } from '@app/modules/customer/services/customer.service';
import { ClientCredentialProtected } from '@app/modules/client-credential/decorators/client-credential.decorator';
import { FeatureFlagProtected } from '@app/modules/feature-flag/decorators/feature-flag.decorator';
import { ENUM_FEATURE_FLAG } from '@app/modules/feature-flag/enums/feature-flag.enum';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { WorkspacePayload } from '@app/modules/workspace/decorators/workspace.decorator';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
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
import {
    MarketingAudienceCustomersDoc,
    MarketingAudiencePreviewDoc,
} from '../docs/marketing-audience.workspace.doc';
import { MarketingAudienceCustomersRequestDto } from '../dtos/request/marketing-audience-customers.request.dto';
import { MarketingAudiencePreviewRequestDto } from '../dtos/request/marketing-audience-preview.request.dto';
import { MarketingAudiencePreviewResponseDto } from '../dtos/response/marketing-audience-preview.response.dto';
import { MarketingAudienceService } from '../services/marketing-audience.service';

// 3rd-party surface: count and list who a preset or conditions reach, before
// a send. Saved audiences live in MarketingSavedAudienceClientController.
@ApiTags('modules.client.marketingAudience')
@FeatureFlagProtected(ENUM_FEATURE_FLAG.MARKETING)
@Controller('/marketing/audiences')
export class MarketingAudienceClientController {
    constructor(
        private readonly audienceService: MarketingAudienceService,
        private readonly customerService: CustomerService,
        private readonly marketingService: CustomerMarketingService,
        private readonly paginationService: PaginationService
    ) {}

    @MarketingAudiencePreviewDoc('client')
    @Response('marketingAudience.workspace.preview')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @HttpCode(HttpStatus.OK)
    @Post('/preview')
    async preview(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Body() body: MarketingAudiencePreviewRequestDto
    ): Promise<IResponse<MarketingAudiencePreviewResponseDto>> {
        return {
            data: await this.audienceService.preview(workspace.id, body),
        };
    }

    @MarketingAudienceCustomersDoc('client')
    @ResponsePaging('marketingAudience.workspace.customers')
    @ClientCredentialProtected({
        subject: ENUM_POLICY_SUBJECT.MARKETING,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @HttpCode(HttpStatus.OK)
    @Post('/customers')
    async customers(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @PaginationQuery() { _limit, _offset }: PaginationListDto,
        @Body() body: MarketingAudienceCustomersRequestDto
    ): Promise<IResponsePaging<CustomerGetResponseDto>> {
        const { platform, accountId, search, ...audience } = body;

        const { ids, total } = await this.audienceService.reached(
            workspace.id,
            audience,
            _limit,
            _offset,
            { filter: { platform, accountId, search } }
        );

        const [found, summaries, marketing] = await Promise.all([
            this.customerService.findByWorkspace(workspace.id, {
                id: { $in: ids },
            }),
            this.customerService.summarizeConversations(ids, workspace.id),
            this.marketingService.summarize(ids),
        ]);
        // Keep the audience's order: latest message first.
        const byId = new Map(found.map(c => [c.id, c]));
        const customers = ids.flatMap(id => byId.get(id) ?? []);

        return {
            _pagination: {
                total,
                totalPage: this.paginationService.totalPage(total, _limit),
            },
            data: this.customerService.mapList(customers, summaries, marketing),
        };
    }
}
