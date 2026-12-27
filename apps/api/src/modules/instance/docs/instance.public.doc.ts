import {
    Doc,
    DocAuth,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { applyDecorators } from '@nestjs/common';
import { InstanceSetupRequestDto } from '../dtos/request/instance.setup.request.dto';
import { InstanceResponseDto } from '../dtos/response/instance.response.dto';

export function InstancePublicGetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'what the sign-in and setup pages need to know' }),
        DocAuth({ xApiKey: true }),
        DocResponse<InstanceResponseDto>('instance.get', {
            dto: InstanceResponseDto,
        })
    );
}

export function InstancePublicSetupDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'create the first superadmin of a self-hosted server (only while it has no account)',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: InstanceSetupRequestDto,
        }),
        DocAuth({ xApiKey: true }),
        DocResponse('instance.setup')
    );
}
