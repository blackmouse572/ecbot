import { ApiProperty } from '@nestjs/swagger';
import {
    ArrayMaxSize,
    ArrayMinSize,
    IsArray,
    IsNotEmpty,
    IsString,
    IsUUID,
    MaxLength,
} from 'class-validator';

export class ClientCredentialMcpConnectRequestDto {
    @ApiProperty({
        description:
            'The consent handle the MCP server put in the /mcp/connect link',
        example: 'q7Yz0c3pBv2Jx9mK4tR1sW8uE6nA5dLh',
    })
    @IsNotEmpty()
    @IsString()
    @MaxLength(200)
    handle: string;

    @ApiProperty({
        description:
            'The assistant asking to connect, as the MCP server named it. Used to name the API keys "<client> (MCP)".',
        example: 'Claude Code',
    })
    @IsNotEmpty()
    @IsString()
    @MaxLength(80)
    clientName: string;

    @ApiProperty({
        description: 'The workspaces the assistant may work in',
        example: ['820a8918-85e4-4582-8185-c2c3611d5ab8'],
        type: [String],
    })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(50)
    @IsUUID('all', { each: true })
    workspaceIds: string[];
}
