import { CustomerAdminBatchDeleteRequestDto } from 'src/modules/customer/dtos/request/customer.admin-batch-delete.request.dto';
import { BatchResultResponseDto } from '@app/common/batch/dtos/batch.response.dto';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import {
    Doc,
    DocAuth,
    DocGuard,
    DocRequest,
    DocResponse,
    DocResponsePaging,
} from '@app/common/doc/decorators/doc.decorator';
import { applyDecorators } from '@nestjs/common';
import {
    CustomerAdminDocParamsId,
    CustomerAdminDocQueryFilters,
} from '../constants/customer.doc.constant';
import { CustomerAdminGetResponseDto } from '../dtos/response/customer.admin-get.response.dto';
import { CustomerAdminListResponseDto } from '../dtos/response/customer.admin-list.response.dto';

export function CustomerAdminListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'list customers across every workspace, newest first' }),
        DocRequest({ queries: [...CustomerAdminDocQueryFilters] }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponsePaging<CustomerAdminListResponseDto>('customer.admin.list', {
            dto: CustomerAdminListResponseDto,
        })
    );
}

export function CustomerAdminGetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'get one customer with their channels, tags and conversation count',
        }),
        DocRequest({ params: [...CustomerAdminDocParamsId] }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse('customer.admin.get', {
            dto: CustomerAdminGetResponseDto,
        })
    );
}

export function CustomerAdminBatchDeleteDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'permanently erase several customers',
            description:
                'Erase every customer in `ids` in its own workspace, like the workspace erase: customer, merged profiles, contact points, conversations, messages and media. At most 20 ids per call, since each erase is heavy and runs inside the request.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: CustomerAdminBatchDeleteRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<BatchResultResponseDto>('customer.admin.batchDelete', {
            dto: BatchResultResponseDto,
        })
    );
}
