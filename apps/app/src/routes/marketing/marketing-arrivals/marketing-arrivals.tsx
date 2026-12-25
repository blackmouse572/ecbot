import { useCustomerArrivalReport } from "@/hooks/api/customer-arrivals";
import { SingleColumnPage } from "@repo/ui/layout";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { useOverviewRange } from "../marketing-overview/use-overview-range";
import { ArrivalsHero } from "./components/arrivals-hero";
import { ArrivalsTable } from "./components/arrivals-table";

/**
 * Khách đến từ: where new customers came from, found by Ecbot on its own
 * (ads, website, posts, stories, code links, direct messages). Read only:
 * there is nothing to create.
 */
export const MarketingArrivals = () => {
  const { t } = useTranslation();
  const { range, days, setRange } = useOverviewRange();
  const { report, isLoading, isError, error } = useCustomerArrivalReport(range);

  if (isError) {
    throw error;
  }

  return (
    <SingleColumnPage>
      <Helmet>
        <title>{t("customerArrival.report.navTitle")} - Ecbot</title>
      </Helmet>
      <ArrivalsHero
        report={report}
        range={range}
        days={days}
        setRange={setRange}
      />
      <ArrivalsTable rows={report?.rows ?? []} isLoading={isLoading} />
    </SingleColumnPage>
  );
};
