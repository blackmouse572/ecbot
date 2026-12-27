import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import {
    ENUM_AI_PROVIDER_KIND,
    ENUM_AI_PROVIDER_SOURCE,
} from '../../enums/ai-provider.enum';

/** One provider as the settings page shows it. The key itself never leaves the API. */
export class AiProviderResponseDto {
    @ApiPropertyOptional({
        description: 'Absent for the env provider, which cannot be edited.',
    })
    @Expose()
    id?: string;

    @ApiProperty({
        required: true,
        description:
            'Short id used in model names (`<slug>:<model>`). Never changes.',
        example: 'claude',
    })
    @Expose()
    slug: string;

    @ApiProperty({ required: true, example: 'Claude' })
    @Expose()
    name: string;

    @ApiProperty({ enum: ENUM_AI_PROVIDER_KIND, required: true })
    @Expose()
    kind: ENUM_AI_PROVIDER_KIND;

    @ApiProperty({ enum: ENUM_AI_PROVIDER_SOURCE, required: true })
    @Expose()
    source: ENUM_AI_PROVIDER_SOURCE;

    @ApiPropertyOptional({
        description: 'Last 4 characters of the key.',
        example: '7c2e',
    })
    @Expose()
    keyLast4?: string;

    @ApiPropertyOptional()
    @Expose()
    baseUrl?: string;

    @ApiPropertyOptional()
    @Expose()
    accountId?: string;

    @ApiPropertyOptional()
    @Expose()
    region?: string;

    @ApiPropertyOptional()
    @Expose()
    createdAt?: Date;

    @ApiPropertyOptional()
    @Expose()
    updatedAt?: Date;
}
