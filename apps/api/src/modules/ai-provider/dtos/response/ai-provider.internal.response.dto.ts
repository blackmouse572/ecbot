import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { ENUM_AI_PROVIDER_KIND } from '../../enums/ai-provider.enum';

/** A provider with its decrypted key, for the AI service only (system route). */
export class AiProviderInternalResponseDto {
    @ApiProperty({ required: true })
    @Expose()
    slug: string;

    @ApiProperty({ enum: ENUM_AI_PROVIDER_KIND, required: true })
    @Expose()
    kind: ENUM_AI_PROVIDER_KIND;

    @ApiPropertyOptional()
    @Expose()
    apiKey?: string;

    @ApiPropertyOptional()
    @Expose()
    baseUrl?: string;

    @ApiPropertyOptional()
    @Expose()
    accountId?: string;

    @ApiPropertyOptional()
    @Expose()
    region?: string;
}
