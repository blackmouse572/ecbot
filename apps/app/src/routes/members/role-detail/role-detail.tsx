import { useWorkspaceRole } from "@/hooks/api/workspace-roles";
import { Container, Heading } from "@medusajs/ui";
import { SingleColumnPageSkeleton } from "@repo/ui/common-components";
import { SingleColumnPage } from "@repo/ui/layout";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { PermissionsField } from "../role-create/components/role-form/permissions-field";
import { ROLE_SUBJECTS } from "../role-create/constants";
import { RoleHeaderSection } from "./role-header-section";

/** A role's page: who holds it and, read-only, the create form's matrix (08a). */
export const RoleDetail = () => {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const { role, isLoading } = useWorkspaceRole(id!);

  if (isLoading || !role) {
    return <SingleColumnPageSkeleton />;
  }

  type Permissions = Parameters<typeof PermissionsField>[0]["value"];
  // The owner can do everything, whatever rows its role holds.
  const permissions = (
    role.type === "WORKSPACE_OWNER"
      ? ROLE_SUBJECTS.map((s) => ({ subject: s.value, action: ["manage"] }))
      : role.permissions
  ) as Permissions;

  return (
    <SingleColumnPage>
      <RoleHeaderSection role={role} />
      <Container className="flex flex-col gap-y-4 px-6 py-4">
        <Heading level="h2">{t("roles.detail.permissions")}</Heading>
        <PermissionsField value={permissions} readOnly />
      </Container>
    </SingleColumnPage>
  );
};
