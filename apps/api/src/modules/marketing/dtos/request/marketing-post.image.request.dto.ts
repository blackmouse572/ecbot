import { ApiProperty } from '@nestjs/swagger';

/** The multipart body of a post picture: one JPEG under `file`. */
export class MarketingPostImageRequestDto {
    @ApiProperty({
        type: 'string',
        format: 'binary',
        description: 'A JPEG, up to 8 MB',
    })
    file: unknown;
}
