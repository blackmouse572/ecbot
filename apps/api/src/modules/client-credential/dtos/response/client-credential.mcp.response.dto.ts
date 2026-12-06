import { ApiProperty } from '@nestjs/swagger';

export class ClientCredentialMcpWorkspaceResponseDto {
    @ApiProperty({ example: '820a8918-85e4-4582-8185-c2c3611d5ab8' })
    id: string;

    @ApiProperty({ example: 'Lumi Shop' })
    name: string;

    @ApiProperty({ example: 'lumi-shop' })
    slug: string;

    @ApiProperty({
        description: "The workspace's avatar URL",
        example: 'https://api.dicebear.com/10.x/loops/svg?seed=fern',
        nullable: true,
        type: String,
    })
    avatar: string | null;

    @ApiProperty({ description: 'Whether the user owns it', example: false })
    isOwner: boolean;

    @ApiProperty({
        description: "A member's role there, as the role list names it",
        example: 'Sales',
        nullable: true,
        type: String,
    })
    role: string | null;

    @ApiProperty({
        description:
            'Whether the member may create API keys there, which connecting an assistant does',
        example: true,
    })
    canConnect: boolean;
}

export class ClientCredentialMcpConnectResponseDto {
    @ApiProperty({
        description:
            'One-time code (2 minutes) the MCP server redeems to finish signing the assistant in',
        example: 'Hq3v0m4G5xYw2pJk9TzL1sR8uE6nA5dBcF7iO0aZyXw',
    })
    code: string;
}

export class ClientCredentialMcpRedeemWorkspaceResponseDto {
    @ApiProperty({ example: '820a8918-85e4-4582-8185-c2c3611d5ab8' })
    id: string;

    @ApiProperty({ example: 'Lumi Shop' })
    name: string;

    @ApiProperty({ example: 'lumi-shop' })
    slug: string;

    @ApiProperty({
        description:
            'The new "<client> (MCP)" client credential, as key:secret. Shown only here.',
        example:
            'zCa6pmuBaZx149eHH1vXa1QLX:fLqpaHJMpm6taTdL6MA6jtt6ZIX9Un8gYlT',
    })
    apiKey: string;
}

export class ClientCredentialMcpRedeemResponseDto {
    @ApiProperty({ example: 'f1e2d3c4-b5a6-4789-8abc-def012345678' })
    userId: string;

    @ApiProperty({ type: [ClientCredentialMcpRedeemWorkspaceResponseDto] })
    workspaces: ClientCredentialMcpRedeemWorkspaceResponseDto[];
}
