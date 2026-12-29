import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsString, IsUUID } from 'class-validator';

export class AccountLinkConfirmRequestDto {
    @ApiProperty({ description: 'selectionId from the link preview' })
    @IsUUID()
    selectionId: string;

    @ApiProperty({
        description:
            'Platform ids of the new channels to connect. May be empty for a reconnect: channels already in this workspace always reconnect.',
        type: [String],
        example: ['123456789012345'],
    })
    @IsArray()
    @ArrayMaxSize(500)
    @IsString({ each: true })
    externalIds: string[];
}
