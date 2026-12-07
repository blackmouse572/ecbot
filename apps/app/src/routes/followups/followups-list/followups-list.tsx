import { Container, Heading, Tabs } from "@medusajs/ui";
import { SingleColumnPage } from "@repo/ui/layout";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { FOLLOWUP_TAB_PARAM, FOLLOWUP_TABS } from "../constants";
import { FollowupTabCount } from "./components/followup-tab-count";
import { FollowupsTabList } from "./components/followups-tab-list";

/** Nhắc hẹn: only the reminders agents set, by day. Customers waiting for a
 * person are a filter in Hội thoại. */
export function FollowupsList() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab =
    FOLLOWUP_TABS.find((x) => x.key === searchParams.get(FOLLOWUP_TAB_PARAM)) ??
    FOLLOWUP_TABS[0];

  const setTab = (key: string) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (key === FOLLOWUP_TABS[0].key) next.delete(FOLLOWUP_TAB_PARAM);
        else next.set(FOLLOWUP_TAB_PARAM, key);
        return next;
      },
      { replace: true },
    );

  return (
    <SingleColumnPage>
      <Helmet>
        <title>{t("followups.title")} - Ecbot</title>
      </Helmet>
      <Container className="divide-y p-0">
        <div className="flex flex-col gap-y-4 px-4 py-4 sm:px-6">
          <Heading level="h1">{t("followups.title")}</Heading>
          <Tabs value={tab.key} onValueChange={setTab}>
            <Tabs.List>
              {FOLLOWUP_TABS.map((option) => (
                <Tabs.Trigger key={option.key} value={option.key}>
                  {t(`followups.tabs.${option.key}`)}
                  <FollowupTabCount status={option.status} />
                </Tabs.Trigger>
              ))}
            </Tabs.List>
          </Tabs>
        </div>
        <FollowupsTabList key={tab.key} tab={tab} />
      </Container>
    </SingleColumnPage>
  );
}
