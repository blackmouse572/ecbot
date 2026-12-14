import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { MaintenanceRunResponseDto } from './maintenance.run.response.dto';

export class MaintenanceScriptListResponseDto {
    @ApiProperty({
        type: String,
        required: true,
        example: 'builtin-skill',
        description: 'Script key: a core script or one the hosted edition adds',
    })
    @Expose()
    key: string;

    @ApiProperty({ required: true })
    @Expose()
    supportsDryRun: boolean;

    @ApiProperty({ type: MaintenanceRunResponseDto, required: false })
    @Type(() => MaintenanceRunResponseDto)
    @Expose()
    lastRun?: MaintenanceRunResponseDto;
}
