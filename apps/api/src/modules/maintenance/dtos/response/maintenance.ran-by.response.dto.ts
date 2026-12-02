import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

export class MaintenanceRanByResponseDto {
    @ApiProperty({ required: true })
    @Expose()
    id: string;

    @ApiProperty({ required: true })
    @Expose()
    name: string;
}
