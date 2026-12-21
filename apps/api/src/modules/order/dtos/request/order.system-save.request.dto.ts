import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize,
    ArrayMinSize,
    IsArray,
    IsBoolean,
    IsInt,
    IsNotEmpty,
    IsOptional,
    IsString,
    IsUUID,
    MaxLength,
    Min,
    ValidateNested,
} from 'class-validator';
import { ORDER_CHAT_MAX_ITEMS } from '../../constants/order.constant';

export class OrderSystemSaveItemRequestDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(255)
    @ApiProperty({ example: 'Kem chống nắng 50ml' })
    name: string;

    @IsInt()
    @Min(1)
    @ApiProperty({ example: 1 })
    quantity: number;

    @IsOptional()
    @IsInt()
    @Min(0)
    @ApiProperty({
        type: Number,
        required: false,
        nullable: true,
        description:
            'Price of one unit in minor units, as the bot quoted it. Missing: the order needs a check.',
    })
    unitPrice?: number | null;
}

// The order a customer agreed to in chat, as the bot read it back.
export class OrderSystemSaveRequestDto {
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(ORDER_CHAT_MAX_ITEMS)
    @ValidateNested({ each: true })
    @Type(() => OrderSystemSaveItemRequestDto)
    @ApiProperty({ type: [OrderSystemSaveItemRequestDto] })
    items: OrderSystemSaveItemRequestDto[];

    @IsOptional()
    @IsString()
    @MaxLength(32)
    @ApiProperty({ required: false })
    phone?: string;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    @ApiProperty({ required: false })
    address?: string;

    @IsOptional()
    @IsString()
    @MaxLength(1000)
    @ApiProperty({ required: false })
    note?: string;

    @IsOptional()
    @IsUUID()
    @ApiProperty({ required: false })
    conversationId?: string;

    @IsBoolean()
    @ApiProperty({
        description:
            'The agent closes orders itself: a priced, sure order is confirmed.',
    })
    close: boolean;

    @IsOptional()
    @IsBoolean()
    @ApiProperty({ required: false })
    unsure?: boolean;

    @IsOptional()
    @IsString()
    @MaxLength(64)
    @ApiProperty({
        required: false,
        description:
            'Code of an order saved earlier in this chat, to replace it',
    })
    replaceCode?: string;

    @IsOptional()
    @IsString()
    @MaxLength(8)
    @ApiProperty({ required: false, example: 'vi' })
    language?: string;
}
