import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** Who saved a setting: only these fields leave the API, never the user row. */
export class SystemSettingUpdatedByResponseDto {
    @ApiProperty({ required: true })
    @Expose()
    id: string;

    @ApiProperty({ required: true })
    @Expose()
    name: string;
}
