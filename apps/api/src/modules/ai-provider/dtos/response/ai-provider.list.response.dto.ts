import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { AiProviderResponseDto } from './ai-provider.response.dto';

export class AiProviderListResponseDto {
    @ApiProperty({ type: AiProviderResponseDto, isArray: true, required: true })
    @Type(() => AiProviderResponseDto)
    @Expose()
    providers: AiProviderResponseDto[];

    @ApiProperty({
        required: true,
        description:
            'True when at least one provider is set up, so the AI can reply. The first-run setup waits for this.',
    })
    @Expose()
    ready: boolean;
}
