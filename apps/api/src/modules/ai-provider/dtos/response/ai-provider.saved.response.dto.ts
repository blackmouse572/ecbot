import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ENUM_SYSTEM_SETTING_KEY } from 'src/modules/system-setting/enums/system-setting.enum';
import { AiProviderResponseDto } from './ai-provider.response.dto';

export class AiProviderSavedResponseDto {
    @ApiProperty({ type: AiProviderResponseDto, required: true })
    @Type(() => AiProviderResponseDto)
    @Expose()
    provider: AiProviderResponseDto;

    @ApiProperty({
        enum: ENUM_SYSTEM_SETTING_KEY,
        isArray: true,
        required: true,
        description: 'The jobs (model settings) this provider took on.',
    })
    @Expose()
    jobs: ENUM_SYSTEM_SETTING_KEY[];
}
