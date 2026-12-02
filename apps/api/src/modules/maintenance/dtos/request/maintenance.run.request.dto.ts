import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class MaintenanceRunRequestDto {
    @ApiProperty({
        description: 'Report what the script would change without writing.',
        required: false,
        default: false,
    })
    @IsOptional()
    @IsBoolean()
    dryRun?: boolean;
}
