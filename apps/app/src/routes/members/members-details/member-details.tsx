import { useMe, useWorkspaceMember } from "@/hooks/api";
import { useIsWorkspaceOwner } from "@/hooks/use-is-workspace-owner";
import { TwoColumnPageSkeleton } from "@repo/ui/common-components";
import { TwoColumnPage } from "@repo/ui/layout";
import { useParams } from "react-router-dom";
import { MemberActivitySection } from "./components/member-activity-section/member-activity-section";
import { MemberHeaderSection } from "./components/member-header-section/member-header-section";
import { MemberInfoSection } from "./components/member-info-section/member-info-section";
import { MemberRoleSection } from "./components/member-role-section/member-role-section";

/**
 * A workspace member: who they are, their role and what it allows, and
 * their activity. Any member can open it; the owner also gets change-role
 * and remove, and only the owner or the member themself sees the activity
 * (the API scopes everyone else's activity list to their own).
 */
export function MemberDetails() {
  const { id } = useParams();
  const { member, isLoading, isError, error } = useWorkspaceMember(id!);
  const { user: me } = useMe();
  const { isOwner } = useIsWorkspaceOwner();

  if (isError) {
    throw error;
  }

  if (isLoading || !member) {
    return <TwoColumnPageSkeleton mainSections={3} sidebarSections={1} />;
  }

  const canSeeActivity = isOwner || me?.id === member.user.id;

  return (
    <TwoColumnPage hasOutlet>
      <TwoColumnPage.Main>
        <MemberHeaderSection member={member} />
        <MemberRoleSection member={member} />
        {canSeeActivity && <MemberActivitySection userId={member.user.id} />}
      </TwoColumnPage.Main>
      <TwoColumnPage.Sidebar>
        <MemberInfoSection member={member} />
      </TwoColumnPage.Sidebar>
    </TwoColumnPage>
  );
}
