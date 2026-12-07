import { toolRunTitle } from "@/components/tool-runs/tool-run-text";
import { ToolRunsDrawer } from "@/components/tool-runs/tool-runs-drawer";
import { useChatbotToolRuns, useListTools } from "@/hooks/api/tools";
import { useMemo, type FC } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  chatbotId: string;
  workspace: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Lượt gọi gần đây: every tool call this agent made, newest first, to debug
 * the ones customers report as failing. */
export const ChatbotToolInvocations: FC<Props> = ({
  chatbotId,
  workspace,
  open,
  onOpenChange,
}) => {
  const { t } = useTranslation();
  const { tools } = useListTools(workspace, undefined, { enabled: open });
  const query = useChatbotToolRuns(workspace, chatbotId, { enabled: open });

  const toolNames = useMemo(
    () =>
      new Map(
        (tools ?? []).map((tool) => [tool.id, tool.displayName || tool.name]),
      ),
    [tools],
  );

  return (
    <ToolRunsDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={t("tools.invocations.title")}
      subtitle={t("tools.invocations.subtitle")}
      query={query}
      rowTitle={(run) =>
        toolRunTitle(toolNames.get(run.toolId), run.actionName) ||
        t("tools.invocations.unknownTool")
      }
    />
  );
};
