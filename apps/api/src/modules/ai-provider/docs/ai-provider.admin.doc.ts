import {
    Doc,
    DocAuth,
    DocGuard,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { applyDecorators } from '@nestjs/common';
import { AiProviderDocParamsId } from '../constants/ai-provider.doc.constant';
import { AiProviderCreateRequestDto } from '../dtos/request/ai-provider.create.request.dto';
import { AiProviderUpdateRequestDto } from '../dtos/request/ai-provider.update.request.dto';
import { AiProviderFeatureListResponseDto } from '../dtos/response/ai-provider.feature-list.response.dto';
import { AiProviderListResponseDto } from '../dtos/response/ai-provider.list.response.dto';
import { AiProviderResponseDto } from '../dtos/response/ai-provider.response.dto';
import { AiProviderSavedResponseDto } from '../dtos/response/ai-provider.saved.response.dto';
import { AiProviderTestResponseDto } from '../dtos/response/ai-provider.test.response.dto';
import { SystemSettingDocParamsKey } from 'src/modules/system-setting/constants/system-setting.doc.constant';
import { AiProviderModelGroupListResponseDto } from '../dtos/response/ai-provider.model-group-list.response.dto';

const guarded = () => [
    DocAuth({ xApiKey: true, jwtAccessToken: true }),
    DocGuard({ role: true, policy: true }),
];

export function AiProviderAdminListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'list the AI providers this instance runs on, and whether AI is ready',
        }),
        ...guarded(),
        DocResponse<AiProviderListResponseDto>('aiProvider.admin.list', {
            dto: AiProviderListResponseDto,
        })
    );
}

export function AiProviderAdminFeaturesDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'how each AI feature runs now: on, on its fallback, or off, and why',
        }),
        ...guarded(),
        DocResponse<AiProviderFeatureListResponseDto>(
            'aiProvider.admin.features',
            { dto: AiProviderFeatureListResponseDto }
        )
    );
}

export function AiProviderAdminModelsDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'the models each provider offers for one model setting, grouped by provider (costs nothing)',
        }),
        DocRequest({ params: SystemSettingDocParamsKey }),
        ...guarded(),
        DocResponse<AiProviderModelGroupListResponseDto>(
            'aiProvider.admin.models',
            { dto: AiProviderModelGroupListResponseDto }
        )
    );
}

export function AiProviderAdminTestDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'test a provider without saving it (lists its models, costs nothing)',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AiProviderCreateRequestDto,
        }),
        ...guarded(),
        DocResponse<AiProviderTestResponseDto>('aiProvider.admin.test', {
            dto: AiProviderTestResponseDto,
        })
    );
}

export function AiProviderAdminCreateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'test, then add a provider; it takes the AI jobs still without one',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AiProviderCreateRequestDto,
        }),
        ...guarded(),
        DocResponse<AiProviderSavedResponseDto>('aiProvider.admin.create', {
            dto: AiProviderSavedResponseDto,
        })
    );
}

export function AiProviderAdminUpdateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'rename a provider or change its key (a new key is tested first)',
        }),
        DocRequest({
            params: AiProviderDocParamsId,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AiProviderUpdateRequestDto,
        }),
        ...guarded(),
        DocResponse<AiProviderResponseDto>('aiProvider.admin.update', {
            dto: AiProviderResponseDto,
        })
    );
}

export function AiProviderAdminDeleteDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'remove a provider and its key; the providers left take its jobs',
        }),
        DocRequest({ params: AiProviderDocParamsId }),
        ...guarded(),
        DocResponse('aiProvider.admin.delete')
    );
}
