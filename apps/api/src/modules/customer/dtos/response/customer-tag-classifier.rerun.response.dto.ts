import { ApiProperty } from '@nestjs/swagger';

export class CustomerTagClassifierRerunResponseDto {
    @ApiProperty({ description: 'Conversations queued for the classifier' })
    queued: number;
}
