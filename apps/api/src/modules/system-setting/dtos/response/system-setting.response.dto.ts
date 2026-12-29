import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import {
    ENUM_SYSTEM_SETTING_GROUP,
    ENUM_SYSTEM_SETTING_KEY,
    ENUM_SYSTEM_SETTING_MODEL_KIND,
    ENUM_SYSTEM_SETTING_SOURCE,
    ENUM_SYSTEM_SETTING_TYPE,
} from '../../enums/system-setting.enum';
import { SystemSettingValue } from '../../interfaces/system-setting.interface';
import { SystemSettingUpdatedByResponseDto } from './system-setting.updated-by.response.dto';

export class SystemSettingResponseDto {
    @ApiProperty({ enum: ENUM_SYSTEM_SETTING_KEY, required: true })
    @Expose()
    key: ENUM_SYSTEM_SETTING_KEY;

    @ApiProperty({ enum: ENUM_SYSTEM_SETTING_GROUP, required: true })
    @Expose()
    group: ENUM_SYSTEM_SETTING_GROUP;

    @ApiProperty({ enum: ENUM_SYSTEM_SETTING_TYPE, required: true })
    @Expose()
    type: ENUM_SYSTEM_SETTING_TYPE;

    @ApiPropertyOptional({
        enum: ENUM_SYSTEM_SETTING_MODEL_KIND,
        description:
            'MODEL only: which models fit; GET /:key/models lists them.',
    })
    @Expose()
    modelKind?: ENUM_SYSTEM_SETTING_MODEL_KIND;

    @ApiProperty({
        description:
            'The saved value, or null when nothing is saved and the service that reads it uses its own env or default.',
        oneOf: [{ type: 'string' }, { type: 'number' }],
        nullable: true,
        required: true,
    })
    @Expose()
    value: SystemSettingValue | null;

    @ApiProperty({ enum: ENUM_SYSTEM_SETTING_SOURCE, required: true })
    @Expose()
    source: ENUM_SYSTEM_SETTING_SOURCE;

    @ApiPropertyOptional({
        description: 'SECONDS only: smallest allowed value.',
    })
    @Expose()
    min?: number;

    @ApiPropertyOptional({
        description: 'SECONDS only: largest allowed value.',
    })
    @Expose()
    max?: number;

    @ApiPropertyOptional({ description: 'When the saved value last changed.' })
    @Expose()
    updatedAt?: Date;

    @ApiPropertyOptional({
        type: SystemSettingUpdatedByResponseDto,
        description: 'Who saved the value. Absent when nothing is saved.',
    })
    @Type(() => SystemSettingUpdatedByResponseDto)
    @Expose()
    updatedBy?: SystemSettingUpdatedByResponseDto;
}
