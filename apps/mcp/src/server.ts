import { McpServer } from "@modelcontextprotocol/server";
import { clientCredentialClientControllerMeV1 } from "@repo/client";
import { env } from "./env";
import { registerAccountTools } from "./tools/accounts";
import { registerAnalyticsTools } from "./tools/analytics";
import { registerChatbotTools } from "./tools/chatbots";
import { registerConversationTools } from "./tools/conversations";
import { registerCustomerTools } from "./tools/customers";
import { registerKnowledgeTools } from "./tools/knowledge";
import { registerMarketingTools } from "./tools/marketing";
import { registerMarketingPostTools } from "./tools/marketing-posts";
import { registerPlanTools } from "./tools/plan";
import { registerSkillTools } from "./tools/skills";
import { registerWorkspaceToolTools } from "./tools/workspace-tools";
import { registerWorkspaceTools } from "./tools/workspaces";
import type { WorkspaceSession } from "./session";
import type { Allows, ApiOptions } from "./tools/shared";

// One server per request, bound to the caller's key. The key travels with
// each API call instead of living on the shared @repo/client instance, so
// concurrent requests in one isolate can't pick up each other's key.
//
// A tools/list asks the API once what the key may do and lists only those
// tools. Any other request registers every tool and skips the lookup: the
// API checks each call anyway. An OAuth sign-in holds a key per workspace:
// its list is what any of them may do, since the agent can switch between
// them without listing again, and the API refuses what the active one can't.
export async function createEcbotServer(
  apiKey: string,
  listingTools: boolean,
  session?: WorkspaceSession,
): Promise<McpServer> {
  // Declared up front so a key that may use no tool gets an empty list, not
  // "Method not found".
  const server = new McpServer(
    { name: "ecbot", version: "0.1.0" },
    { capabilities: { tools: {} } },
  );
  // Workers have fetch but not XMLHttpRequest, axios's browser default, and
  // workerd rejects the `cache: 'default'` axios's fetch adapter sets.
  const api: ApiOptions = {
    auth: apiKey,
    baseURL: env.SERVER_URL,
    adapter: "fetch",
    fetchOptions: { cache: "no-store" },
  };

  const keys = session ? session.workspaces.map((w) => w.apiKey) : [apiKey];
  const permissions = listingTools
    ? await findAllPermissions(api, keys)
    : undefined;
  const allows: Allows = (subject, action) =>
    !permissions ||
    permissions.some((p) => p.subject === subject && p.action.includes(action));

  registerChatbotTools(server, api, allows);
  registerKnowledgeTools(server, api, allows);
  registerConversationTools(server, api, allows);
  registerCustomerTools(server, api, allows);
  registerWorkspaceToolTools(server, api, allows);
  registerSkillTools(server, api, allows);
  registerAccountTools(server, api, allows);
  registerMarketingTools(server, api, allows);
  registerMarketingPostTools(server, api, allows);
  registerAnalyticsTools(server, api, allows);
  registerPlanTools(server, api, allows);
  if (session) registerWorkspaceTools(server, session);

  return server;
}

// Undefined when the API can't say for any key (a wrong key, an outage):
// every tool is then listed, and each call reports the API's own error.
async function findAllPermissions(api: ApiOptions, keys: string[]) {
  const found = await Promise.all(
    keys.map((auth) =>
      clientCredentialClientControllerMeV1({ ...api, auth }).then(
        ({ data }) => data?.data?.permissions,
      ),
    ),
  );
  const known = found.filter((p) => p !== undefined);
  return known.length > 0 ? known.flat() : undefined;
}
