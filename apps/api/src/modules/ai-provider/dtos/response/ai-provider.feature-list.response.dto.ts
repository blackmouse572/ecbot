import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { AiProviderFeatureResponseDto } from './ai-provider.feature.response.dto';

export class AiProviderFeatureListResponseDto {
    @ApiProperty({
        type: AiProviderFeatureResponseDto,
        isArray: true,
        required: true,
    })
    @Type(() => AiProviderFeatureResponseDto)
    @Expose()
    features: AiProviderFeatureResponseDto[];
}
