import { queryKeysFactory } from "@/libs/query-factory";
import {
  clientCredentialMcpUserControllerConnectV1,
  clientCredentialMcpUserControllerWorkspacesV1,
  type ClientCredentialMcpConnectRequestDto,
  type ClientCredentialMcpWorkspaceResponseDto,
} from "@repo/client";
import { useMutation, useQuery } from "@tanstack/react-query";

export type {
  ClientCredentialMcpConnectRequestDto,
  ClientCredentialMcpWorkspaceResponseDto,
};

export const mcpConnectKeys = queryKeysFactory("mcp-connect");

/** Every workspace of the user, with their role and whether they may connect it. */
export function useMcpWorkspaces() {
  return useQuery({
    queryKey: mcpConnectKeys.list(),
    queryFn: async () => {
      const res = await clientCredentialMcpUserControllerWorkspacesV1({
        throwOnError: true,
      });
      return (res.data as A).data as ClientCredentialMcpWorkspaceResponseDto[];
    },
  });
}

/** "Cho phép": returns the one-time code the MCP server redeems. */
export function useAllowMcpConnection() {
  return useMutation({
    mutationFn: async (body: ClientCredentialMcpConnectRequestDto) => {
      const res = await clientCredentialMcpUserControllerConnectV1({
        body,
        throwOnError: true,
      });
      return ((res.data as A).data as { code: string }).code;
    },
  });
}
