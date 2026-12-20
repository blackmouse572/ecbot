import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

export class OrderSettingsGetResponseDto {
    @Expose()
    @ApiProperty({
        description:
            'Quản lý đơn hàng trong Ecbot. Off hides the order screens; tool orders are still recorded',
    })
    enabled: boolean;

    @Expose()
    @ApiProperty({ example: 'LUMI' })
    codePrefix: string;

    @Expose()
    @ApiProperty({
        example: 'LUMI-0042',
        description: 'The code the next generated order gets',
    })
    nextCode: string;
}
