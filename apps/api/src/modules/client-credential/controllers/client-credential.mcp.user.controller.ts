import { Response } from '@app/common/response/decorators/response.decorator';
import { IResponse } from '@app/common/response/interfaces/response.interface';
import { ApiKeyProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessProtected,
    AuthJwtPayload,
} from '@app/modules/auth/decorators/auth.jwt.decorator';
import { UserProtected } from '@app/modules/user/decorators/user.decorator';
import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
    ClientCredentialMcpConnectDoc,
    ClientCredentialMcpWorkspacesDoc,
} from '../docs/client-credential.mcp.doc';
import { ClientCredentialMcpConnectRequestDto } from '../dtos/request/client-credential.mcp.connect.request.dto';
import {
    ClientCredentialMcpConnectResponseDto,
    ClientCredentialMcpWorkspaceResponseDto,
} from '../dtos/response/client-credential.mcp.response.dto';
import { ClientCredentialMcpService } from '../services/client-credential.mcp.service';

// The consent page (/mcp/connect) behind "Cho phép": not workspace-scoped,
// since one sign-in may cover several workspaces. Each one is checked for
// CLIENT_CREDENTIAL create, the rule for making an API key by hand.
@ApiTags('modules.user.clientCredential')
@Controller({
    version: '1',
    path: '/mcp',
})
export class ClientCredentialMcpUserController {
    constructor(private readonly mcpService: ClientCredentialMcpService) {}

    @ClientCredentialMcpWorkspacesDoc()
    @Response('clientCredential.mcpWorkspaces')
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/workspaces')
    async workspaces(
        @AuthJwtPayload('user') userId: string
    ): Promise<IResponse<ClientCredentialMcpWorkspaceResponseDto[]>> {
        return { data: await this.mcpService.listWorkspaces(userId) };
    }

    @ClientCredentialMcpConnectDoc()
    @Response('clientCredential.mcpConnect')
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Throttle({ default: { ttl: 60000, limit: 10 } })
    @HttpCode(HttpStatus.OK)
    @Post('/connect')
    async connect(
        @AuthJwtPayload('user') userId: string,
        @Body() dto: ClientCredentialMcpConnectRequestDto
    ): Promise<IResponse<ClientCredentialMcpConnectResponseDto>> {
        const code = await this.mcpService.issueCode(userId, dto);
        return { data: { code } };
    }
}
