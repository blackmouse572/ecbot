import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsNotEmpty } from 'class-validator';

export class CustomerTagClassifierRerunRequestDto {
    @Type(() => Date)
    @IsDate()
    @IsNotEmpty()
    @ApiProperty({
        description:
            'Rerun on every conversation a customer wrote in since this date; at most 90 days back.',
        example: '2026-11-24T00:00:00.000Z',
    })
    since: Date;
}
