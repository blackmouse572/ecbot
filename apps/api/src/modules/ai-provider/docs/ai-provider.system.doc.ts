import {
    Doc,
    DocAuth,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { applyDecorators } from '@nestjs/common';
import { AiProviderInternalResponseDto } from '../dtos/response/ai-provider.internal.response.dto';

export function AiProviderSystemListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'the AI providers with their keys, for the AI service',
        }),
        DocAuth({ xApiKey: true }),
        DocResponse<AiProviderInternalResponseDto>('aiProvider.system.list', {
            dto: AiProviderInternalResponseDto,
            isArray: true,
        })
    );
}
