import { useInvitations } from "@/hooks/api/invitations";
import { useJoinRequests } from "@/hooks/api/join-requests";
import { useIsWorkspaceOwner } from "@/hooks/use-is-workspace-owner";

/** Both lists are owner-only in the API (WorkspaceOwnerProtected). */
const INVITATION_QUERY = {
  orderBy: "createdAt",
  orderDirection: "DESC",
  page: 1,
  perPage: 100,
} as const;

/**
 * Who is waiting to join: open invitations and join requests. Only the owner
 * sees them, on top of Đội ngũ and as the count beside it in the sidebar.
 */
export const usePendingTeam = () => {
  const { isOwner } = useIsWorkspaceOwner();
  const invitations = useInvitations(INVITATION_QUERY, { enabled: isOwner });
  const joinRequests = useJoinRequests({ enabled: isOwner });

  const pendingInvitations = isOwner ? (invitations.invitations ?? []) : [];
  const pendingRequests = isOwner ? (joinRequests.joinRequests ?? []) : [];

  return {
    invitations: pendingInvitations,
    joinRequests: pendingRequests,
    count: pendingInvitations.length + pendingRequests.length,
  };
};
