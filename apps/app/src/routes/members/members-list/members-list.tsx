import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { enterprisePageAlerts } from "../../enterprise.page-alert";
import { MemberListTable } from "./components/account-list-table";
import { PendingCard } from "./components/pending-card";

const MembersPageHead = () => {
  const { t } = useTranslation();
  return <Helmet title={`${t("app.nav.members.header")} - Ecbot`} />;
};

export const MembersListPage = () => (
  <div className="flex flex-col gap-y-3">
    <MembersPageHead />
    {enterprisePageAlerts("members").map((Alert, index) => (
      <Alert key={index} />
    ))}
    <PendingCard />
    <MemberListTable />
  </div>
);
