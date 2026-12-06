import {
    Doc,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import {
    MarketingDocSurface,
    marketingDocAuth,
    marketingDocParams,
} from './marketing.doc.surface';
import { applyDecorators } from '@nestjs/common';
import { MarketingOverviewResponseDto } from '../dtos/response/marketing-overview.response.dto';

export function MarketingOverviewGetDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'Tổng quan: customers per stage against the start of the range (7, 30 or 90 days), funnel per channel, moves, Việc nên làm counts and list health',
        }),
        DocRequest({ params: marketingDocParams(surface) }),
        marketingDocAuth(surface),
        DocResponse<MarketingOverviewResponseDto>(
            'marketingOverview.workspace.get',
            { dto: MarketingOverviewResponseDto }
        )
    );
}
