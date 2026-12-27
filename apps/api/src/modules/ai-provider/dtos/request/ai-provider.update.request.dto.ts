import { OmitType, PartialType } from '@nestjs/swagger';
import { AiProviderCreateRequestDto } from './ai-provider.create.request.dto';

/** Rename a provider or change its key or fields. A new key or field is tested before it is saved. The kind never changes. */
export class AiProviderUpdateRequestDto extends PartialType(
    OmitType(AiProviderCreateRequestDto, ['kind'] as const)
) {}
