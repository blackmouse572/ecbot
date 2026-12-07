import {
  followupQueryKeys,
  type FollowupListQuery,
} from "@/hooks/api/followups";
import queryClient from "@/libs/query-client";
import { getWorkspaceParams } from "@/libs/workspace-params";
import { followupWorkspaceControllerListV1 } from "@repo/client";
import type { LoaderFunctionArgs } from "react-router-dom";
import { FOLLOWUP_CONSTANTS, FOLLOWUP_TAB_PARAM } from "../constants";
import { followupTab } from "../followup-tab";

// The open tab's list, as FollowupsTabList asks for it.
export const followupsLoader = async ({
  params,
  request,
}: LoaderFunctionArgs) => {
  const workspace = getWorkspaceParams(params);
  const tab = followupTab(
    new URL(request.url).searchParams.get(FOLLOWUP_TAB_PARAM),
  );
  const defaultQuery: FollowupListQuery = {
    status: tab.status,
    perPage: FOLLOWUP_CONSTANTS.PAGE_SIZE,
  };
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
