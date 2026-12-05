import { ApiProperty } from '@nestjs/swagger';

/** The workspace that already owns an account a link tried to connect. */
export class AccountLinkSkippedWorkspaceResponseDto {
    @ApiProperty({ example: 'ws_123' })
    id: string;

    @ApiProperty({ example: 'My Shop' })
    name: string;
}
