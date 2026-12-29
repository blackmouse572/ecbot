import { ApiProperty } from '@nestjs/swagger';
import {
    ArrayMaxSize,
    ArrayMinSize,
    IsArray,
    IsString,
    IsUUID,
} from 'class-validator';

export class AccountLinkConfirmRequestDto {
    @ApiProperty({ description: 'selectionId from the link preview' })
    @IsUUID()
    selectionId: string;

    @ApiProperty({
        description: 'Platform ids of the channels to connect',
        type: [String],
        example: ['123456789012345'],
    })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(500)
    @IsString({ each: true })
    externalIds: string[];
}
