import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ENUM_AI_PROVIDER_KIND } from '../../enums/ai-provider.enum';
import { AiProviderModelResponseDto } from './ai-provider.model.response.dto';

/** One provider's models that can do a job, for the model picker. */
export class AiProviderModelGroupResponseDto {
    @ApiProperty({ required: true, example: 'claude' })
    @Expose()
    slug: string;

    @ApiProperty({ required: true, example: 'Claude' })
    @Expose()
    name: string;

    @ApiProperty({ required: true, enum: ENUM_AI_PROVIDER_KIND })
    @Expose()
    kind: ENUM_AI_PROVIDER_KIND;

    @ApiProperty({
        description:
            'OpenRouter models keep their bare id; other providers send `<slug>:<model>`, the value a model setting saves.',
        type: AiProviderModelResponseDto,
        isArray: true,
        required: true,
    })
    @Type(() => AiProviderModelResponseDto)
    @Expose()
    models: AiProviderModelResponseDto[];
}
