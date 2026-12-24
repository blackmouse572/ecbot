import { useIsWorkspaceOwner } from "@/hooks/use-is-workspace-owner";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { MembersRoleCell } from "@/routes/members/members-list/components/account-list-table/member-role-cell";
import { useRoleLabel } from "@/routes/members/hooks/use-role-label";
import { ArrowUpRightOnBox } from "@medusajs/icons";
import { Button, Container, Heading, Text } from "@medusajs/ui";
import type { WorkspaceMemberGetResponseDto } from "@repo/client";
import { Section, SectionRow } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useMemberPermissions } from "../../hooks/use-member-permissions";
import {
  type AreaAccess,
  summarizePermissions,
} from "../../permission-summary";

type MemberRoleSectionProps = { member: WorkspaceMemberGetResponseDto };

/**
 * The member's role and what it lets them do in each area. The breakdown
 * shows only when the viewer may read it (see useMemberPermissions).
 */
export const MemberRoleSection: FC<MemberRoleSectionProps> = ({ member }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { isOwner } = useIsWorkspaceOwner();
  const roleLabel = useRoleLabel();
  const permissions = useMemberPermissions(member);
  const { role } = member;
  const isOwnerRole = role.type === "WORKSPACE_OWNER";
  const description = isOwnerRole
    ? t("roles.access.full")
    : roleLabel(role).description;
  const areas = permissions
    ? summarizePermissions(permissions).filter((a) => a.level !== "none")
    : undefined;

  const accessLabel = (area: AreaAccess) =>
    area.level === "custom"
      ? area.actions.map((action) => t(`roles.actions.${action}`)).join(", ")
      : t(`roles.access.${area.level}`);

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between gap-x-4 px-6 py-4">
        <div className="flex min-w-0 flex-col gap-y-1">
          <div className="flex items-center gap-x-2">
            <Heading level="h2">{t("members.detail.role")}</Heading>
            <MembersRoleCell size="small" memberRole={role} />
          </div>
          {description && (
            <Text size="small" className="text-ui-fg-subtle">
              {description}
            </Text>
          )}
        </div>
        {isOwner && !isOwnerRole && (
          <Button
            variant="transparent"
            size="small"
            className="shrink-0 whitespace-nowrap"
            asChild
          >
            <Link
              to={`/${workspaceSlug}/${ROUTES.Settings}/${ROUTES.WorkspaceRoles}/${role.id}`}
            >
              {t("members.detail.viewRole")}
              <ArrowUpRightOnBox />
            </Link>
          </Button>
        )}
      </div>
      {areas && areas.length > 0 && (
        <Section>
          {areas.map((area) => (
            <SectionRow
              key={area.key}
              title={t(area.labelKey)}
              value={accessLabel(area)}
            />
          ))}
        </Section>
      )}
    </Container>
  );
};
