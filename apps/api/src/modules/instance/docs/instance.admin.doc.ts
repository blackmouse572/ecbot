import {
    Doc,
    DocAuth,
    DocGuard,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { applyDecorators } from '@nestjs/common';
import { InstanceSignUpRequestDto } from '../dtos/request/instance.sign-up.request.dto';
import { InstanceAdminResponseDto } from '../dtos/response/instance.admin.response.dto';

export function InstanceAdminGetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'the sign-up switch and which services are set up' }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<InstanceAdminResponseDto>('instance.admin.get', {
            dto: InstanceAdminResponseDto,
        })
    );
}

export function InstanceAdminUpdateSignUpDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'let anyone create an account, or invited people only',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: InstanceSignUpRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<InstanceAdminResponseDto>('instance.admin.updateSignUp', {
            dto: InstanceAdminResponseDto,
        })
    );
}
