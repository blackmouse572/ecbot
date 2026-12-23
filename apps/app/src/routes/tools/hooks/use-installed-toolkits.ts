import { getToolkitSlug, useListTools } from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useMemo } from "react";

// A shop has a handful of tools; one page covers them all.
const ALL_TOOLS = { page: 1, perPage: 100 };

/** The store apps this workspace already installed, by toolkit slug. */
export const useInstalledToolkits = () => {
  const { workspaceSlug } = useWorkspaceParams();
  const { tools } = useListTools(workspaceSlug, ALL_TOOLS);

  return useMemo(
    () =>
      new Set(
        (tools ?? [])
          .map((tool) => getToolkitSlug(tool))
          .filter((slug): slug is string => !!slug),
      ),
    [tools],
  );
};
