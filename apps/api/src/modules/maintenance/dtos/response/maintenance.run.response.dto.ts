import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { MaintenanceRanByResponseDto } from './maintenance.ran-by.response.dto';

/** One run of a script, read back from its activity row. */
export class MaintenanceRunResponseDto {
    @ApiProperty({
        type: String,
        required: true,
        example: 'builtin-skill',
        description: 'Script key: a core script or one the hosted edition adds',
    })
    @Expose()
    script: string;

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
