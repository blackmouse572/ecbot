import type {
  AnalyticsTab,
  WorkspaceAnalytics,
} from "@/hooks/api/workspace-analytics";
import { EASE_OUT } from "@/libs/motion";
import { Tabs } from "@medusajs/ui";
import { TwoColumnPage } from "@repo/ui/layout";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRef, type FC, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { BotSection } from "./bot-section";
import { ConversionSection } from "./conversion-section";
import { CustomersSection } from "./customers-section";
import { MarketingSection } from "./marketing-section";
import { ScrollShadowRow } from "./scroll-shadow-row";
import { LOADING_ANALYTICS } from "../../constants";

type AnalyticsTabsProps = {
  data?: WorkspaceAnalytics;
  tabs: AnalyticsTab[];
  tab?: AnalyticsTab;
  onTabChange: (tab: AnalyticsTab) => void;
  /** Sections still loading render with placeholders at full height. */
  isLoading?: boolean;
  /** The right-hand column next to the tab content. */
  sidebar: ReactNode;
};

const TAB_MOTION = {
  enter: (direction: number) => ({ opacity: 0, x: direction * 32 }),
  center: { opacity: 1, x: 0 },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction * -24,
    transition: { duration: 0.12, ease: EASE_OUT },
  }),
};

/** The tab row across the page, then two columns: the open tab on the left,
 * `sidebar` on the right. */
export const AnalyticsTabs: FC<AnalyticsTabsProps> = ({
  data,
  tabs,
  tab,
  onTabChange,
  isLoading,
  sidebar,
}) => {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const section = <K extends AnalyticsTab>(key: K) =>
    data?.[key] ?? (isLoading ? LOADING_ANALYTICS[key] : undefined);
  const conversion = section("conversion");
  const marketing = section("marketing");
  const bot = section("bot");
  const customers = section("customers");

  const activeTab = tab && tabs.includes(tab) ? tab : tabs[0];
  const activeIndex = activeTab ? tabs.indexOf(activeTab) : -1;
  const previousIndex = useRef(activeIndex);
  const direction = useRef(0);
  if (activeIndex !== previousIndex.current) {
    direction.current = activeIndex > previousIndex.current ? 1 : -1;
    previousIndex.current = activeIndex;
  }

  const variants = reduceMotion
    ? {
        enter: { opacity: 0 },
        center: { opacity: 1 },
        exit: { opacity: 0, transition: { duration: 0.12, ease: EASE_OUT } },
      }
    : TAB_MOTION;

  const content = (value: AnalyticsTab) => {
    switch (value) {
      case "conversion":
        return conversion ? (
          <ConversionSection data={conversion} isLoading={!data?.conversion} />
        ) : null;
      case "marketing":
        return marketing ? (
          <MarketingSection data={marketing} isLoading={!data?.marketing} />
        ) : null;
      case "bot":
        return bot ? <BotSection data={bot} isLoading={!data?.bot} /> : null;
      case "customers":
        return customers ? (
          <CustomersSection data={customers} isLoading={!data?.customers} />
        ) : null;
    }
  };

  return (
    <Tabs
      value={activeTab}
      onValueChange={(value) => onTabChange(value as AnalyticsTab)}
      className="flex flex-col gap-y-3"
    >
      {tabs.length > 0 && (
        <ScrollShadowRow>
          <Tabs.List className="w-max pb-1">
            {tabs.map((value) => (
              <Tabs.Trigger
                key={value}
                value={value}
                className="shrink-0 whitespace-nowrap"
              >
                {t(`dashboard.analytics.tabs.${value}`)}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        </ScrollShadowRow>
      )}
      <TwoColumnPage hasOutlet={false}>
        <TwoColumnPage.Main>
          {activeTab && (
            // Clip the horizontal slide to the tab content width.
            <Tabs.Content value={activeTab} className="w-full overflow-x-clip">
              <AnimatePresence
                mode="wait"
                initial={false}
                custom={direction.current}
              >
                <motion.div
                  key={activeTab}
                  custom={direction.current}
                  variants={variants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                  className="w-full"
                >
                  {content(activeTab)}
                </motion.div>
              </AnimatePresence>
            </Tabs.Content>
          )}
        </TwoColumnPage.Main>
        <TwoColumnPage.Sidebar>{sidebar}</TwoColumnPage.Sidebar>
      </TwoColumnPage>
    </Tabs>
  );
};
