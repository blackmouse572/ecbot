import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsEnum,
    IsNotEmpty,
    IsOptional,
    IsString,
    IsUrl,
    Matches,
    MaxLength,
} from 'class-validator';
import {
    AI_PROVIDER_ACCOUNT_ID_PATTERN,
    AI_PROVIDER_NAME_MAX_LENGTH,
    AI_PROVIDER_REGION_PATTERN,
} from '../../constants/ai-provider.constant';
import { ENUM_AI_PROVIDER_KIND } from '../../enums/ai-provider.enum';

/** Add a provider, or test one without saving. Which fields a kind needs is checked by the service. */
export class AiProviderCreateRequestDto {
    @ApiProperty({ enum: ENUM_AI_PROVIDER_KIND, required: true })
    @IsEnum(ENUM_AI_PROVIDER_KIND)
    kind: ENUM_AI_PROVIDER_KIND;

    @ApiPropertyOptional({
        description:
            'Shown in the app. Defaults to the kind\'s name ("Claude", "OpenAI 2" for a second one). Required for OPENAI_COMPATIBLE.',
        maxLength: AI_PROVIDER_NAME_MAX_LENGTH,
        example: 'DeepSeek',
    })
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    @MaxLength(AI_PROVIDER_NAME_MAX_LENGTH)
    name?: string;

    @ApiPropertyOptional({
        description:
            'The provider API key. Required for every kind but OPENAI_COMPATIBLE. Saved encrypted, never returned.',
    })
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    @MaxLength(1000)
    apiKey?: string;

    @ApiPropertyOptional({
        description:
            'OPENAI_COMPATIBLE only: the base URL its chat API lives under, e.g. https://api.deepseek.com/v1.',
        example: 'https://api.deepseek.com/v1',
    })
    @IsOptional()
    @IsUrl({
        protocols: ['http', 'https'],
        require_protocol: true,
        require_tld: false,
    })
    @MaxLength(300)
    baseUrl?: string;

    @ApiPropertyOptional({
        description: 'WORKERS_AI only: Cloudflare account ID.',
    })
    @IsOptional()
    @Matches(AI_PROVIDER_ACCOUNT_ID_PATTERN)
    accountId?: string;

    @ApiPropertyOptional({
        description: 'BEDROCK only: AWS region.',
        example: 'us-east-1',
    })
    @IsOptional()
    @Matches(AI_PROVIDER_REGION_PATTERN)
    region?: string;
}
