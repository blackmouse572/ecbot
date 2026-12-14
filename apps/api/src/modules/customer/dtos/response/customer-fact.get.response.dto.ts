import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import {
    ENUM_CUSTOMER_FACT_KIND,
    ENUM_CUSTOMER_FACT_SOURCE,
} from '../../enums/customer-fact.enum';

/** One "Ghi nhớ" line. */
export class CustomerFactGetResponseDto {
    @Expose()
    @ApiProperty()
    id: string;

    @Expose()
    @ApiProperty({ enum: ENUM_CUSTOMER_FACT_KIND })
    kind: ENUM_CUSTOMER_FACT_KIND;

    @Expose()
    @ApiProperty()
    text: string;

    @Expose()
    @ApiProperty({ enum: ENUM_CUSTOMER_FACT_SOURCE })
    source: ENUM_CUSTOMER_FACT_SOURCE;

    @Expose()
    @ApiProperty()
    createdAt: Date;

    @Expose()
    @ApiProperty({ required: false, nullable: true })
    updatedAt?: Date;

    @Expose()
    @ApiProperty({
        type: String,
        required: false,
        nullable: true,
        description: 'The customer message the AI learned this from.',
    })
    sourceMessageId?: string | null;

    @Expose()
    @ApiProperty({ type: String, required: false, nullable: true })
    sourceConversationId?: string | null;
}
