import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { AI_PROVIDER_JOBS } from '../../constants/ai-provider.constant';
import {
    ENUM_AI_PROVIDER_FEATURE,
    ENUM_AI_PROVIDER_FEATURE_REASON,
    ENUM_AI_PROVIDER_FEATURE_STATE,
} from '../../enums/ai-provider.enum';
import { ENUM_SYSTEM_SETTING_KEY } from 'src/modules/system-setting/enums/system-setting.enum';

/** One AI feature and how it runs now (Bật, Dự phòng or Tắt). */
export class AiProviderFeatureResponseDto {
    @ApiProperty({
        description: 'A model setting, or a feature with no setting of its own',
        enum: [...AI_PROVIDER_JOBS, ...Object.values(ENUM_AI_PROVIDER_FEATURE)],
        required: true,
    })
    @Expose()
    job: ENUM_SYSTEM_SETTING_KEY | ENUM_AI_PROVIDER_FEATURE;

    @ApiPropertyOptional({
        description: 'The saved model; left out while the default applies',
        example: 'claude:claude-sonnet-5-6',
    })
    @Expose()
    model?: string;

    @ApiPropertyOptional({
        description: 'Slug of the provider that runs it',
        example: 'claude',
    })
    @Expose()
    provider?: string;

    @ApiProperty({ enum: ENUM_AI_PROVIDER_FEATURE_STATE, required: true })
    @Expose()
    state: ENUM_AI_PROVIDER_FEATURE_STATE;

    @ApiPropertyOptional({ enum: ENUM_AI_PROVIDER_FEATURE_REASON })
    @Expose()
    reason?: ENUM_AI_PROVIDER_FEATURE_REASON;
}
