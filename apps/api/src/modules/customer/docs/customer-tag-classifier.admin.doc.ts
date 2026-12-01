import {
    Doc,
    DocAuth,
    DocGuard,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from 'src/common/doc/enums/doc.enum';
import { applyDecorators } from '@nestjs/common';
import { CustomerTagClassifierRerunRequestDto } from '../dtos/request/customer-tag-classifier.rerun.request.dto';
import { CustomerTagClassifierRerunResponseDto } from '../dtos/response/customer-tag-classifier.rerun.response.dto';

export function CustomerTagClassifierAdminRerunDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'run the customer classifier again on conversations customers wrote in since a date',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: CustomerTagClassifierRerunRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse('customerTagClassifier.admin.rerun', {
            dto: CustomerTagClassifierRerunResponseDto,
        })
    );
}
