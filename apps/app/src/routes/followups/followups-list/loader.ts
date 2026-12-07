import {
  followupQueryKeys,
  type FollowupListQuery,
} from "@/hooks/api/followups";
import queryClient from "@/libs/query-client";
import { getWorkspaceParams } from "@/libs/workspace-params";
import { followupWorkspaceControllerListV1 } from "@repo/client";
import type { LoaderFunctionArgs } from "react-router-dom";
import { FOLLOWUP_CONSTANTS, FOLLOWUP_TABS } from "../constants";

// The first tab's list, as FollowupsTabList asks for it.
const defaultQuery: FollowupListQuery = {
  status: FOLLOWUP_TABS[0].status,
  perPage: FOLLOWUP_CONSTANTS.PAGE_SIZE,
};

export const followupsLoader = async ({ params }: LoaderFunctionArgs) => {
  const workspace = getWorkspaceParams(params);
  const queryKey = followupQueryKeys.list(defaultQuery);
  const data = queryClient.getQueryData(queryKey);
  return (
    data ??
    queryClient.fetchQuery({
      queryKey,
      queryFn: () =>
        followupWorkspaceControllerListV1({
          query: defaultQuery,
          path: { workspace: workspace.workspaceSlug },
        }).then((r) => r.data),
    })
  );
};
