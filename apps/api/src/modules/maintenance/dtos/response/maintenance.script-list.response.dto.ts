import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ENUM_MAINTENANCE_SCRIPT } from '../../enums/maintenance.enum';
import { MaintenanceRunResponseDto } from './maintenance.run.response.dto';

export class MaintenanceScriptListResponseDto {
    @ApiProperty({ enum: ENUM_MAINTENANCE_SCRIPT, required: true })
    @Expose()
    key: ENUM_MAINTENANCE_SCRIPT;

    @ApiProperty({ required: true })
    @Expose()
    supportsDryRun: boolean;

    @ApiProperty({ type: MaintenanceRunResponseDto, required: false })
    @Type(() => MaintenanceRunResponseDto)
    @Expose()
    lastRun?: MaintenanceRunResponseDto;
}
