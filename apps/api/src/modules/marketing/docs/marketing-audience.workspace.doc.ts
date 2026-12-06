import {
    Doc,
    DocRequest,
    DocResponse,
    DocResponsePaging,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { CustomerGetResponseDto } from '@app/modules/customer/dtos/response/customer.get.response.dto';
import {
    MarketingDocSurface,
    marketingDocAuth,
    marketingDocParams,
} from './marketing.doc.surface';
import { applyDecorators } from '@nestjs/common';
import { MarketingAudienceCustomersRequestDto } from '../dtos/request/marketing-audience-customers.request.dto';
import { MarketingAudiencePreviewRequestDto } from '../dtos/request/marketing-audience-preview.request.dto';
import { MarketingAudiencePreviewResponseDto } from '../dtos/response/marketing-audience-preview.response.dto';

export function MarketingAudiencePreviewDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'Count the customers a preset or conditions reach, those left out by reason, and reached customers per channel',
        }),
        DocRequest({
            params: marketingDocParams(surface),
            dto: MarketingAudiencePreviewRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        marketingDocAuth(surface),
        DocResponse<MarketingAudiencePreviewResponseDto>(
            'marketingAudience.workspace.preview',
            { dto: MarketingAudiencePreviewResponseDto }
        )
    );
}

export function MarketingAudienceCustomersDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'List the customers a preset or conditions reach, latest message first',
        }),
        DocRequest({
            params: marketingDocParams(surface),
            dto: MarketingAudienceCustomersRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        marketingDocAuth(surface),
        DocResponsePaging<CustomerGetResponseDto>(
            'marketingAudience.workspace.customers',
            { dto: CustomerGetResponseDto }
        )
    );
}
