import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useAccount } from "@/hooks/api";
import { useMediaQuery } from "@/hooks/use-media-query";
import { TwoColumnPageSkeleton } from "@repo/ui/common-components";
import { SingleColumnPage, TwoColumnPage } from "@repo/ui/layout";
import { useLoaderData, useParams } from "react-router-dom";
import { AccountAlertSection } from "./components/account-alert-section/account-alert-section";
import { AccountApiChannelSection } from "./components/account-api-channel-section/account-api-channel-section";
import { AccountChatbotSection } from "./components/account-chatbot-section/account-chatbot-section";
import { AccountHistoryImportSection } from "./components/account-history-import-section";
import { AccountKakaoChannelSection } from "./components/account-kakao-channel-section/account-kakao-channel-section";
import { AccountGeneralSection } from "./components/account-general-section/account-general-section";
import { AccountTelegramChannelSection } from "./components/account-telegram-channel-section/account-telegram-channel-section";
import { AccountWebsiteWidgetSection } from "./components/account-website-widget-section/account-website-widget-section";
import type { accountDetailsLoader } from "./loader";
import { accountPollMs } from "./account-poll-ms";

export function AccountDetails() {
  const initialData = useLoaderData() as Awaited<
    ReturnType<typeof accountDetailsLoader>
  >;

  const { id } = useParams();
  // A phone stacks the columns, so an alert that needs the owner moves up
  // under the header instead of landing below every setup section.
  const isPhone = useMediaQuery(PHONE_QUERY);
  const { account, isLoading, isError, error } = useAccount(id!, {
    initialData: initialData,
    refetchInterval: (query) => accountPollMs((query.state.data as A)?.data),
  });

  if (isLoading || !account) {
    return (
      <TwoColumnPageSkeleton
        mainSections={4}
        sidebarSections={3}
        showJSON
        showMetadata
      />
    );
  }

  if (isError) {
    throw error;
  }

  const alertFirst =
    isPhone && (account.status !== "ACTIVE" || !!account.sendFailingSince);
  return (
    <SingleColumnPage>
      <TwoColumnPage
        hasOutlet={false}
        sidebarProps={{ className: "size-full md:size-auto" }}
      >
        <TwoColumnPage.Main>
          <AccountGeneralSection item={account} />
          {alertFirst && <AccountAlertSection item={account} />}
          <AccountWebsiteWidgetSection item={account} />
          <AccountKakaoChannelSection item={account} />
          <AccountApiChannelSection item={account} />
          <AccountTelegramChannelSection item={account} />
        </TwoColumnPage.Main>
        <TwoColumnPage.Sidebar>
          {!alertFirst && <AccountAlertSection item={account} />}
          <AccountChatbotSection accountId={account.id} type={account.type} />
          <AccountHistoryImportSection item={account} />
        </TwoColumnPage.Sidebar>
      </TwoColumnPage>
    </SingleColumnPage>
  );
}
