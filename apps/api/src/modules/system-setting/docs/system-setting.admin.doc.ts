import {
    Doc,
    DocAuth,
    DocGuard,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { applyDecorators } from '@nestjs/common';
import { ChatbotModelResponseDto } from 'src/modules/chatbot/dtos/response/chatbot.model.response.dto';
import { SystemSettingDocParamsKey } from '../constants/system-setting.doc.constant';
import { SystemSettingUpdateRequestDto } from '../dtos/request/system-setting.update.request.dto';
import { SystemSettingResponseDto } from '../dtos/response/system-setting.response.dto';

export function SystemSettingAdminListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'list the system settings and where each value comes from',
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<SystemSettingResponseDto>('systemSetting.admin.list', {
            dto: SystemSettingResponseDto,
            isArray: true,
        })
    );
}

export function SystemSettingAdminUpdateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'save a value for one system setting' }),
        DocRequest({
            params: [...SystemSettingDocParamsKey],
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: SystemSettingUpdateRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<SystemSettingResponseDto>('systemSetting.admin.update', {
            dto: SystemSettingResponseDto,
        })
    );
}

export function SystemSettingAdminResetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'delete the saved value so env or the default applies again',
        }),
        DocRequest({ params: [...SystemSettingDocParamsKey] }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<SystemSettingResponseDto>('systemSetting.admin.reset', {
            dto: SystemSettingResponseDto,
        })
    );
}

export function SystemSettingAdminModelsDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'list the OpenRouter models one AI model setting can be set to',
        }),
        DocRequest({ params: [...SystemSettingDocParamsKey] }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<ChatbotModelResponseDto>('systemSetting.admin.models', {
            dto: ChatbotModelResponseDto,
            isArray: true,
        })
    );
}
