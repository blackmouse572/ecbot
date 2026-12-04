// What an OAuth sign-in grants: one "<client> (MCP)" API key per workspace
// the user ticked on the consent page. Stored, encrypted, as the grant's
// props by @cloudflare/workers-oauth-provider.
export interface GrantWorkspace {
  id: string;
  name: string;
  slug: string;
  apiKey: string;
}

export interface GrantProps {
  workspaces: GrantWorkspace[];
}

// The workspaces of one MCP request signed in with OAuth. Tool calls use the
// active one's key; switch_workspace changes which one is active for the
// requests that follow.
export interface WorkspaceSession {
  workspaces: GrantWorkspace[];
  activeId: string;
  switchTo(workspaceId: string): Promise<void>;
}
