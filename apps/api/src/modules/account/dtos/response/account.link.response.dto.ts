import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional } from 'class-validator';
import { AccountGetDetailResponseDto } from './account.detail.response.dto';
import { AccountLinkSkippedPageResponseDto } from './account.link-skipped-page.response.dto';

/**
 * Result of a link attempt. When the login itself already belongs to another
 * workspace, the object is built from the OAuth profile instead of a stored
 * row: `id` is empty and `createdAt`/`updatedAt` are the attempt time.
 */
export class AccountLinkResponseDto extends AccountGetDetailResponseDto {
    @ApiProperty({
        description: 'Facebook pages associated with the account',
        type: [AccountGetDetailResponseDto],
    })
    @IsOptional()
    pages?: any;

    @ApiProperty({
        description:
            'Accounts the login manages that another workspace already connected, so they were not connected here. Includes the login itself when another workspace has it.',
        type: [AccountLinkSkippedPageResponseDto],
        required: false,
    })
    @IsOptional()
    skippedPages?: AccountLinkSkippedPageResponseDto[];

    @ApiProperty({
        description: 'Total number of cookies associated with the account',
        example: 5,
    })
    @IsNotEmpty()
    totalCookies: number;

    @ApiProperty({
        description: 'Total number of proxies associated with the account',
        example: 3,
    })
    @IsNotEmpty()
    totalProxies: number;
}
