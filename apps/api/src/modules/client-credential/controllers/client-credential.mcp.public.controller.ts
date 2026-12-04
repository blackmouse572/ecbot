import { Response } from '@app/common/response/decorators/response.decorator';
import { IResponse } from '@app/common/response/interfaces/response.interface';
import {
    Body,
    Controller,
    HttpCode,
    HttpStatus,
    Post,
    UnauthorizedException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ClientCredentialMcpRedeemDoc } from '../docs/client-credential.mcp.doc';
import { ClientCredentialMcpRedeemRequestDto } from '../dtos/request/client-credential.mcp.redeem.request.dto';
import { ClientCredentialMcpRedeemResponseDto } from '../dtos/response/client-credential.mcp.response.dto';
import { ENUM_CLIENT_CREDENTIAL_STATUS_CODE_ERROR } from '../enums/client-credential.status-code.enum';
import { ClientCredentialMcpService } from '../services/client-credential.mcp.service';

// Called by the MCP worker, which holds no API key of its own: the one-time
// code (32 random bytes, 2 minutes, single use, bound to the consent handle)
// is the credential, as an OAuth authorization code is.
@ApiTags('modules.public.clientCredential')
@Controller({
    version: '1',
    path: '/mcp',
})
export class ClientCredentialMcpPublicController {
    constructor(private readonly mcpService: ClientCredentialMcpService) {}

    @ClientCredentialMcpRedeemDoc()
    @Response('clientCredential.mcpRedeem')
    // Only the MCP worker calls this, so the IP limit is shared by every
    // sign-in going through one worker egress: keep it well above real
    // traffic. The code itself is unguessable (256 bits).
    @Throttle({ default: { ttl: 60000, limit: 120 } })
    @HttpCode(HttpStatus.OK)
    @Post('/redeem')
    async redeem(
        @Body() { code, handle }: ClientCredentialMcpRedeemRequestDto
    ): Promise<IResponse<ClientCredentialMcpRedeemResponseDto>> {
        const connection = await this.mcpService.redeem(code, handle);
        if (!connection) {
            throw new UnauthorizedException({
                statusCode:
                    ENUM_CLIENT_CREDENTIAL_STATUS_CODE_ERROR.MCP_CODE_INVALID,
                message: 'clientCredential.error.mcpCodeInvalid',
            });
        }
        return { data: connection };
    }
}
