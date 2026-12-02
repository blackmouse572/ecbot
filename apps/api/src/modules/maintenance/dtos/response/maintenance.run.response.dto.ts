import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ENUM_MAINTENANCE_SCRIPT } from '../../enums/maintenance.enum';
import { MaintenanceRanByResponseDto } from './maintenance.ran-by.response.dto';

/** One run of a script, read back from its activity row. */
export class MaintenanceRunResponseDto {
    @ApiProperty({ enum: ENUM_MAINTENANCE_SCRIPT, required: true })
    @Expose()
    script: ENUM_MAINTENANCE_SCRIPT;

    @ApiProperty({ required: true })
    @Expose()
    dryRun: boolean;

    @ApiPropertyOptional({
        description:
            'What the script reports, e.g. { subscribed: 3, failed: 0 }. Absent when the run failed.',
        type: 'object',
        additionalProperties: { type: 'number' },
    })
    @Expose()
    counts?: Record<string, number>;

    @ApiProperty({
        description: 'Why the run failed. Absent when it succeeded.',
        required: false,
    })
    @Expose()
    error?: string;

    @ApiProperty({ required: true })
    @Expose()
    ranAt: Date;

    @ApiProperty({ type: MaintenanceRanByResponseDto, required: false })
    @Type(() => MaintenanceRanByResponseDto)
    @Expose()
    ranBy?: MaintenanceRanByResponseDto;
}
