import { ApiProperty } from '@nestjs/swagger';
import { IsUrl, MaxLength } from 'class-validator';

export class KnowledgeItemLinkCheckRequestDto {
    @ApiProperty({
        description: 'The link pasted into a URL item',
        example: 'https://docs.google.com/spreadsheets/d/1Kq8vR2mXo7d/edit',
    })
    @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
    @MaxLength(2048)
    url: string;
}
