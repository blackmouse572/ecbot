import { useWorkspaceRole } from "@/hooks/api/workspace-roles";
import { SingleColumnPageSkeleton } from "@repo/ui/common-components";
import { SingleColumnPage } from "@repo/ui/layout";
import { useParams } from "react-router-dom";
import { RoleAccessCard } from "./role-access-card";
import { RoleHeaderSection } from "./role-header-section";

/** A role's page: who holds it and what it can do (Doop 10d). */
export const RoleDetail = () => {
  const { id } = useParams<{ id: string }>();
  const { role, isLoading } = useWorkspaceRole(id!);

  if (isLoading || !role) {
    return <SingleColumnPageSkeleton />;
  }

  return (
    <SingleColumnPage>
      <RoleHeaderSection role={role} />
      <RoleAccessCard role={role} />
    </SingleColumnPage>
  );
};
