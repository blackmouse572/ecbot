import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
import type { WorkspaceSession } from "../session";
import { READS, SWITCHES, fail } from "./shared";

// Listed only for an OAuth sign-in, which can cover several workspaces. An
// API key belongs to one workspace, so it has nothing to switch.
export function registerWorkspaceTools(
  server: McpServer,
  session: WorkspaceSession,
) {
  server.registerTool(
    "list_workspaces",
    {
      title: "List workspaces",
      description:
        "The Ecbot workspaces (shops) the user connected, and which one the tools work in now. Use switch_workspace to move to another.",
      inputSchema: z.object({}),
      annotations: READS,
    },
    () => ({
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(
            session.workspaces.map(({ id, name, slug }) => ({
              id,
              name,
              slug,
              active: id === session.activeId,
            })),
          ),
        },
      ],
    }),
  );

  server.registerTool(
    "switch_workspace",
    {
      title: "Switch workspace",
      description:
        "Make every following tool call work in another connected workspace (list_workspaces). Tell the user which workspace you are now in.",
      inputSchema: z.object({ workspaceId: z.string() }),
      annotations: SWITCHES,
    },
    async ({ workspaceId }) => {
      const target = session.workspaces.find(
        (w) => w.id === workspaceId || w.slug === workspaceId,
      );
      if (!target) {
        return fail(
          "That workspace is not connected. Ask the user to connect it again from their assistant and tick it.",
        );
      }
      await session.switchTo(target.id);
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({
              active: { id: target.id, name: target.name },
            }),
          },
        ],
      };
    },
  );
}
