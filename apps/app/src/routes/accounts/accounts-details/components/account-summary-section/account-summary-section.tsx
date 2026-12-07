import { useDate } from "@/hooks/use-date";
import { AccountStatusCell } from "@/routes/accounts/accounts-list/components/account-list-table/account-status-cell";
import { Container, Divider, Heading } from "@medusajs/ui";
import type { AccountGetDetailResponseDto } from "@repo/client";
import { Section, SectionRow } from "@repo/ui/common-components";
import { useTranslation } from "react-i18next";

type AccountSummarySectionProps = {
  item: AccountGetDetailResponseDto;
};

export const AccountSummarySection = ({ item }: AccountSummarySectionProps) => {
  const { t } = useTranslation();
  const { getFullDate } = useDate();

  return (
    <Container className="p-0">
      <div className="flex flex-col gap-y-1 p-6 py-4">
        <Heading>{t("chatbot.details.summary.title")}</Heading>
      </div>
      <Divider variant="dashed" />
      <Section variant="spaced">
        <SectionRow title={t("fields.name")} value={item.name} />
        <SectionRow
          title={t("accounts.create.fields.link")}
          value={item.link}
        />
        <SectionRow
          title={t("fields.status")}
          value={
            <AccountStatusCell
              status={item.status}
              failing={!!item.sendFailingSince}
            />
          }
        />
        <SectionRow
          title={t("fields.createdAt")}
          value={getFullDate(item.createdAt)}
        />
        <SectionRow
          title={t("fields.updatedAt")}
          value={getFullDate(item.updatedAt)}
        />
      </Section>
    </Container>
  );
};
