import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { ENUM_SYSTEM_SETTING_KEY } from 'src/modules/system-setting/enums/system-setting.enum';

/** A test that worked. A failed test answers 400 with the reason. */
export class AiProviderTestResponseDto {
    @ApiProperty({
        isArray: true,
        type: String,
        required: true,
        description:
            'Model ids the provider lists, newest first where it says.',
    })
    @Expose()
    models: string[];

    @ApiProperty({
        enum: ENUM_SYSTEM_SETTING_KEY,
        isArray: true,
        required: true,
        description: 'The jobs it would take on if saved now.',
    })
    @Expose()
    jobs: ENUM_SYSTEM_SETTING_KEY[];
}
