import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ENUM_CUSTOMER_ARRIVAL_KIND } from '../../enums/customer-arrival.enum';
import { CustomerArrivalDetailResponseDto } from './customer-arrival.detail.response.dto';

/** One time a customer reached a chat ("Khách đến từ"). */
export class CustomerArrivalGetResponseDto {
    @Expose()
    @ApiProperty()
    id: string;

    @Expose()
    @ApiProperty({ enum: ENUM_CUSTOMER_ARRIVAL_KIND })
    kind: ENUM_CUSTOMER_ARRIVAL_KIND;

    @Expose()
    @ApiProperty({
        description:
            'Groups arrivals into one report row: the ad id, website page, post id or link code. The channel id for DIRECT.',
    })
    key: string;

    @Expose()
    @ApiProperty({
        type: String,
        nullable: true,
        description: 'The ad title, page, post text or code as typed.',
    })
    label: string | null;

    @Expose()
    @Type(() => CustomerArrivalDetailResponseDto)
    @ApiProperty({ type: CustomerArrivalDetailResponseDto })
    detail: CustomerArrivalDetailResponseDto;

    @Expose()
    @ApiProperty()
    conversationId: string;

    @Expose()
    @ApiProperty({ description: 'The channel the chat is on.' })
    accountId: string;

    @Expose()
    @ApiProperty({
        type: String,
        nullable: true,
        description:
            'The message that carried the signal; none for a reopened chat.',
    })
    messageId: string | null;

    @Expose()
    @ApiProperty()
    createdAt: Date;
}
