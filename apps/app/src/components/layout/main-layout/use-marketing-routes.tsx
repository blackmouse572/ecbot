import { useFeatureFlags } from "@/hooks/api/feature-flags";
import { useWorkspace } from "@/hooks/api/workspace";
import { ArrowDownLeft, DocumentText, Link, PaperPlane } from "@medusajs/icons";
import type { INavItem } from "@repo/ui/layout";
import { IconSpeakerphone } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";

import { ROUTES } from "@/routes";
import { MarketingNewBadge } from "./marketing-new-badge";

/** Tiếp thị: tools for shops to market to their customers. One link that
 * opens the overview, with Bài đăng, Chiến dịch, Khách đến từ and Nguồn khách
 * under it. */
export const useMarketingRoutes = (): Omit<INavItem, "pathname">[] => {
  const { t } = useTranslation();
  const { workspace } = useWorkspace();
  const { flags } = useFeatureFlags();
  const { pathname } = useLocation();
  const baseUrl = `/${workspace?.slug}`;
  const marketingUrl = `${baseUrl}/${ROUTES.Marketing}`;
  const sendsUrl = `${marketingUrl}/sends`;
  const postsUrl = `${marketingUrl}/posts`;
  const arrivalsUrl = `${marketingUrl}/arrivals`;
  const ability = { action: "read", subject: "MARKETING" } as const;

  const sources = flags.customerSources
    ? {
        label: t("customerSources.title"),
        to: `${baseUrl}/${ROUTES.CustomerSources}`,
        icon: <Link />,
        ability,
      }
    : undefined;

  if (!flags.marketing) return sources ? [sources] : [];

  return [
    {
      label: t("app.nav.marketing.title"),
      to: marketingUrl,
      icon: <IconSpeakerphone size={15} stroke={1.5} />,
      // The overview's drawers live under it, but Bài đăng, Chiến dịch and
      // Khách đến từ have their own links.
      end: [sendsUrl, postsUrl, arrivalsUrl].some((url) =>
        pathname.startsWith(url),
      ),
      ability,
      badge: <MarketingNewBadge />,
      foldItems: true,
      items: [
        {
          label: t("marketing.posts.navTitle"),
          to: postsUrl,
          icon: <DocumentText />,
          ability,
        },
        {
          label: t("marketing.sends.navTitle"),
          to: sendsUrl,
          icon: <PaperPlane />,
          ability,
        },
        {
          label: t("customerArrival.report.navTitle"),
          to: arrivalsUrl,
          icon: <ArrowDownLeft />,
          ability,
        },
        ...(sources ? [sources] : []),
      ],
    },
  ];
};
