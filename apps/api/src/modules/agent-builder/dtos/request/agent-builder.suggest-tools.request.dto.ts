import { ApiProperty } from '@nestjs/swagger';
import {
    ArrayMaxSize,
    IsArray,
    IsNotEmpty,
    IsOptional,
    IsString,
    MaxLength,
} from 'class-validator';

export class AgentBuilderSuggestToolsRequestDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(50)
    @ApiProperty({
        description: 'Business type id from @repo/agent-blueprint',
        example: 'ecommerce',
    })
    businessType: string;

    @IsArray()
    @ArrayMaxSize(20)
    @IsString({ each: true })
    @MaxLength(50, { each: true })
    @ApiProperty({
        description: 'Goal ids the agent was given',
        example: ['take_orders'],
        type: [String],
    })
    goals: string[];

    @IsString()
    @MaxLength(300)
    @ApiProperty({
        description:
            'What the owner said they manage orders, stock or appointments with; empty when nothing',
        example: 'KiotViet, file Excel',
    })
    uses: string;

    @IsOptional()
    @IsString()
    @MaxLength(1000)
    @ApiProperty({
        required: false,
        description:
            "The owner's description of the business, when they wrote one",
    })
    description?: string;
}
