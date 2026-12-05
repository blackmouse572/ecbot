import {
    Doc,
    DocAuth,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { applyDecorators } from '@nestjs/common';
import { ClientCredentialMcpConnectRequestDto } from '../dtos/request/client-credential.mcp.connect.request.dto';
import { ClientCredentialMcpRedeemRequestDto } from '../dtos/request/client-credential.mcp.redeem.request.dto';
import {
    ClientCredentialMcpConnectResponseDto,
    ClientCredentialMcpRedeemResponseDto,
    ClientCredentialMcpWorkspaceResponseDto,
} from '../dtos/response/client-credential.mcp.response.dto';

export function ClientCredentialMcpWorkspacesDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'workspaces an assistant can be connected to',
            description:
                'Every workspace of the signed-in user, with their role and whether they may create API keys there.',
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocResponse('clientCredential.mcpWorkspaces', {
            dto: ClientCredentialMcpWorkspaceResponseDto,
        })
    );
}

export function ClientCredentialMcpConnectDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'allow an assistant to use the Ecbot MCP server',
            description:
                'Called by the /mcp/connect consent page. Returns a one-time code for the MCP server; no API key is created yet.',
        }),
        DocRequest({
            dto: ClientCredentialMcpConnectRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocResponse('clientCredential.mcpConnect', {
            dto: ClientCredentialMcpConnectResponseDto,
        })
    );
}

export function ClientCredentialMcpRedeemDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'redeem an MCP sign-in code',
            description:
                'Called by the MCP server. Creates a "<client> (MCP)" client credential in each allowed workspace and returns them once.',
        }),
        DocRequest({
            dto: ClientCredentialMcpRedeemRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        DocResponse('clientCredential.mcpRedeem', {
            dto: ClientCredentialMcpRedeemResponseDto,
        })
    );
}
