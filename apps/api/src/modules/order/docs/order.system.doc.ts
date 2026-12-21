import {
    Doc,
    DocAuth,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { applyDecorators } from '@nestjs/common';
import { OrderSystemSaveRequestDto } from '../dtos/request/order.system-save.request.dto';
import { OrderGetResponseDto } from '../dtos/response/order.get.response.dto';

export function OrderSystemSaveDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'Save an order the customer agreed to in chat (apps/ai)',
        }),
        DocAuth({ xApiKey: true }),
        DocRequest({
            dto: OrderSystemSaveRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        DocResponse<OrderGetResponseDto>('order.system.save', {
            dto: OrderGetResponseDto,
        })
    );
}
