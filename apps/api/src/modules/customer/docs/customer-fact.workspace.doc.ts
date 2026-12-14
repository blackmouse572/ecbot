import {
    Doc,
    DocAuth,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { WorkspaceDocParamsId } from '@app/modules/workspace/constants/workspace.doc.constant';
import { applyDecorators } from '@nestjs/common';
import { CustomerDocParamsId } from '../constants/customer.doc.constant';
import { CustomerFactCreateRequestDto } from '../dtos/request/customer-fact.create.request.dto';
import { CustomerFactUpdateRequestDto } from '../dtos/request/customer-fact.update.request.dto';
import { CustomerFactGetResponseDto } from '../dtos/response/customer-fact.get.response.dto';

const params = [...WorkspaceDocParamsId, ...CustomerDocParamsId];
const factParams = [
    ...params,
    { name: 'factId', allowEmptyValue: false, required: true, type: 'string' },
];

export function CustomerFactWorkspaceListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'What the shop remembers about this customer (Ghi nhớ)',
        }),
        DocRequest({ params }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocResponse<CustomerFactGetResponseDto>('customer.fact.list', {
            dto: CustomerFactGetResponseDto,
            isArray: true,
        })
    );
}

export function CustomerFactWorkspaceCreateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'Remember one more fact about this customer' }),
        DocRequest({
            params,
            dto: CustomerFactCreateRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocResponse<CustomerFactGetResponseDto>('customer.fact.create', {
            dto: CustomerFactGetResponseDto,
        })
    );
}

export function CustomerFactWorkspaceUpdateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'Edit a remembered fact; the AI no longer changes it after this',
        }),
        DocRequest({
            params: factParams,
            dto: CustomerFactUpdateRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocResponse<CustomerFactGetResponseDto>('customer.fact.update', {
            dto: CustomerFactGetResponseDto,
        })
    );
}

export function CustomerFactWorkspaceDeleteDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'Forget a fact; the AI will not add it back',
        }),
        DocRequest({ params: factParams }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocResponse('customer.fact.delete')
    );
}
