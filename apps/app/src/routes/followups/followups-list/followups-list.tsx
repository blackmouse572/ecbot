import { Container, Heading, Tabs } from "@medusajs/ui";
import { SingleColumnPage } from "@repo/ui/layout";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { FOLLOWUP_TAB_PARAM, FOLLOWUP_TABS } from "../constants";
import { followupTab } from "../followup-tab";
import { FollowupTabCount } from "./components/followup-tab-count";
import { FollowupsTabList } from "./components/followups-tab-list";

/** Nhắc hẹn: only the reminders agents set, by day. Customers waiting for a
 * person are a filter in Hội thoại. */
export function FollowupsList() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = followupTab(searchParams.get(FOLLOWUP_TAB_PARAM));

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
      {/* A phone drops the card: the top bar names the page, tabs and groups
          sit on the page (Doop 09c). */}
      <Container className="p-0 max-sm:bg-transparent max-sm:shadow-none sm:divide-y">
        <div className="flex flex-col gap-y-4 sm:px-6 sm:py-4">
          <Heading level="h1" className="max-sm:sr-only">
            {t("followups.title")}
          </Heading>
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
