import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { AiProviderModelGroupResponseDto } from './ai-provider.model-group.response.dto';

export class AiProviderModelGroupListResponseDto {
    @ApiProperty({
        type: AiProviderModelGroupResponseDto,
        isArray: true,
        required: true,
    })
    @Type(() => AiProviderModelGroupResponseDto)
    @Expose()
    groups: AiProviderModelGroupResponseDto[];
}
