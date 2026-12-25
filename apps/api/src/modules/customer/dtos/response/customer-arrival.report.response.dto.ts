import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ENUM_CUSTOMER_ARRIVAL_KIND } from '../../enums/customer-arrival.enum';
import { CustomerArrivalDetailResponseDto } from './customer-arrival.detail.response.dto';

export class CustomerArrivalKindTotalResponseDto {
    @Expose()
    @ApiProperty({ enum: ENUM_CUSTOMER_ARRIVAL_KIND })
    kind: ENUM_CUSTOMER_ARRIVAL_KIND;

    @Expose()
    @ApiProperty({
        description: 'Customers whose first arrival ever is in the range.',
    })
    newCustomers: number;

    @Expose()
    @ApiProperty({ description: 'The same count over the range before.' })
    previousNewCustomers: number;
}

/** One ad, page, post or code. */
export class CustomerArrivalReportRowResponseDto {
    @Expose()
    @ApiProperty({ enum: ENUM_CUSTOMER_ARRIVAL_KIND })
    kind: ENUM_CUSTOMER_ARRIVAL_KIND;

    @Expose()
    @ApiProperty()
    key: string;

    @Expose()
    @ApiProperty({ type: String, nullable: true })
    label: string | null;

    @Expose()
    @Type(() => CustomerArrivalDetailResponseDto)
    @ApiProperty({ type: CustomerArrivalDetailResponseDto })
    detail: CustomerArrivalDetailResponseDto;

    @Expose()
    @ApiProperty({ description: 'Khách mới: first arrivals in the range.' })
    newCustomers: number;

    @Expose()
    @ApiProperty({ description: 'Hội thoại: arrivals in the range.' })
    conversations: number;

    @Expose()
    @ApiProperty({
        description:
            'Đã mua: customers with a confirmed order in the range, credited to their latest arrival before it.',
    })
    purchased: number;

    @Expose()
    @ApiProperty({ description: 'Lần cuối: the newest arrival.' })
    lastAt: Date;

    @Expose()
    @ApiProperty({
        enum: ENUM_ACCOUNT_TYPE,
        isArray: true,
        description: 'Kênh: the channels its arrivals came in on.',
    })
    platforms: ENUM_ACCOUNT_TYPE[];

    @Expose()
    @ApiProperty({
        type: Number,
        isArray: true,
        description: 'New customers per day of the range, oldest first.',
    })
    trend: number[];
}

export class CustomerArrivalReportResponseDto {
    @Expose()
    @ApiProperty()
    from: Date;

    @Expose()
    @ApiProperty()
    to: Date;

    @Expose()
    @Type(() => CustomerArrivalKindTotalResponseDto)
    @ApiProperty({ type: CustomerArrivalKindTotalResponseDto, isArray: true })
    kinds: CustomerArrivalKindTotalResponseDto[];

    @Expose()
    @Type(() => CustomerArrivalReportRowResponseDto)
    @ApiProperty({ type: CustomerArrivalReportRowResponseDto, isArray: true })
    rows: CustomerArrivalReportRowResponseDto[];
}
