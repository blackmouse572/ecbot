import { ApiProperty } from '@nestjs/swagger';
import {
    ArrayMaxSize,
    ArrayNotEmpty,
    ArrayUnique,
    IsArray,
    IsUUID,
} from 'class-validator';

// Each erase walks every conversation and message of the customer and
// deletes their media, one customer after another, so the batch is kept
// well under BATCH_MAX_IDS to finish inside the request timeout.
export const CUSTOMER_ERASE_MAX_IDS = 20;

export class CustomerAdminBatchDeleteRequestDto {
    @ApiProperty({
        type: [String],
        description: `Customer ids to erase (max ${CUSTOMER_ERASE_MAX_IDS}).`,
        example: ['0f6b1f4c-1f1a-4f9e-9c1a-9d0b6d2e5a11'],
    })
    @IsArray()
    @ArrayNotEmpty()
    @ArrayUnique()
    @ArrayMaxSize(CUSTOMER_ERASE_MAX_IDS)
    @IsUUID('4', { each: true })
    ids: string[];
}
