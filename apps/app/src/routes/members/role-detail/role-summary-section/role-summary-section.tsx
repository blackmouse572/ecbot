import { useDate } from "@/hooks/use-date";
import { Container, Divider, Heading, StatusBadge } from "@medusajs/ui";
import type { RoleGetResponseDto } from "@repo/client";
import { Section, SectionRow } from "@repo/ui/common-components";
import { useTranslation } from "react-i18next";
import { useRoleLabel } from "../../hooks/use-role-label";

type RoleSummarySectionProps = {
  role: RoleGetResponseDto;
};

export const RoleSummarySection = ({ role }: RoleSummarySectionProps) => {
  const { t } = useTranslation();
  const { getFullDate } = useDate();
  const { label, description } = useRoleLabel()(role);

  return (
    <Container className="p-0">
      <div className="flex flex-col gap-y-1 p-6 py-4">
        <Heading>{t("chatbot.details.summary.title")}</Heading>
      </div>
      <Divider variant="dashed" />
      <Section variant="spaced">
        <SectionRow title={t("fields.name")} value={label} />
        {description && (
          <SectionRow title={t("fields.description")} value={description} />
        )}
        <SectionRow
          title={t("fields.status")}
          value={
            <StatusBadge color={role.isActive ? "green" : "grey"}>
              {role.isActive ? "Active" : "Inactive"}
            </StatusBadge>
          }
        />
        <SectionRow
          title={t("fields.type")}
          value={<StatusBadge color="grey">{role.type}</StatusBadge>}
        />
        <SectionRow
          title={t("roles.fields.permissions")}
          value={`${role.permissions.length} permissions`}
        />
        <SectionRow
          title={t("fields.createdAt")}
          value={getFullDate(role.createdAt)}
        />
        <SectionRow
          title={t("fields.updatedAt")}
          value={getFullDate(role.updatedAt)}
        />
      </Section>
    </Container>
  );
};
