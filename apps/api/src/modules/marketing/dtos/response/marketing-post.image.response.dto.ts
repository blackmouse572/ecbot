import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

export class MarketingPostImageResponseDto {
    @ApiProperty({
        description: 'The public link to send back in `imageUrls`',
        example: 'https://cdn.ecbot.dev/workspace/ws1/marketing-post/5f1c.jpg',
    })
    @Expose()
    url: string;
}
