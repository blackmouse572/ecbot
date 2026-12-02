import { useDate } from "@/hooks/use-date";
import { Container, Heading } from "@medusajs/ui";
import type { WorkspaceMemberGetResponseDto } from "@repo/client";
import { Section, SectionRow } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type MemberInfoSectionProps = { member: WorkspaceMemberGetResponseDto };

/** Side card: where the member is from and when they joined. */
export const MemberInfoSection: FC<MemberInfoSectionProps> = ({ member }) => {
  const { t } = useTranslation();
  const { getFullDate } = useDate();

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">{t("members.detail.info")}</Heading>
      </div>
      <Section>
        <SectionRow
          title={t("profile.fields.country")}
          value={member.user.country?.name ?? "-"}
        />
        <SectionRow
          title={t("fields.joinedAt")}
          value={getFullDate({ date: new Date(member.joinedAt) })}
        />
        <SectionRow
          title={t("fields.updatedAt")}
          value={getFullDate({ date: new Date(member.updatedAt) })}
        />
      </Section>
    </Container>
  );
};
