import {
    Doc,
    DocAuth,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ConversationDocParamsId } from '@app/modules/conversation/constants/conversation.doc.constant';
import { WorkspaceDocParamsId } from '@app/modules/workspace/constants/workspace.doc.constant';
import { applyDecorators } from '@nestjs/common';
import { CustomerDocParamsId } from '../constants/customer.doc.constant';
import { CustomerArrivalGetResponseDto } from '../dtos/response/customer-arrival.get.response.dto';
import { CustomerArrivalReportResponseDto } from '../dtos/response/customer-arrival.report.response.dto';

export function CustomerArrivalReportDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'Khách đến từ: new customers, chats and buyers per ad, page, post or link code',
        }),
        DocRequest({ params: WorkspaceDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocResponse<CustomerArrivalReportResponseDto>(
            'customer.arrival.report',
            { dto: CustomerArrivalReportResponseDto }
        )
    );
}

export function CustomerArrivalCustomerListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: "Where a customer's chats came from, newest first" }),
        DocRequest({
            params: [...WorkspaceDocParamsId, ...CustomerDocParamsId],
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocResponse<CustomerArrivalGetResponseDto>('customer.arrival.list', {
            dto: CustomerArrivalGetResponseDto,
            isArray: true,
        })
    );
}

export function CustomerArrivalConversationListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'Where one chat came from, newest first' }),
        DocRequest({
            params: [...WorkspaceDocParamsId, ...ConversationDocParamsId],
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocResponse<CustomerArrivalGetResponseDto>('customer.arrival.list', {
            dto: CustomerArrivalGetResponseDto,
            isArray: true,
        })
    );
}
