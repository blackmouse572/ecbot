import { Badge } from "@medusajs/ui";
import { useAtom } from "jotai";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { useSidebarRail } from "@repo/ui/layout";

import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes";
import { MARKETING_NEW_DAYS } from "./constants";
import { marketingNewAtom } from "./state";

const DAY_MS = 24 * 60 * 60 * 1000;

/** "Mới" on Tiếp thị until the owner first opens one of its pages, or for
 * MARKETING_NEW_DAYS after it first showed. */
export const MarketingNewBadge = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { workspaceSlug } = useWorkspaceParams();
  const [seen, setSeen] = useAtom(marketingNewAtom);
  const [now] = useState(Date.now);
  const rail = useSidebarRail();

  const visiting = [ROUTES.Marketing, ROUTES.CustomerSources].some((route) =>
    pathname.startsWith(`/${workspaceSlug}/${route}`),
  );

  // From the stored value, not this render's: the atom reads storage once
  // mounted, so `seen` can still be the default here.
  useEffect(() => {
    setSeen((prev) => ({
      firstShownAt: prev.firstShownAt ?? now,
      visited: prev.visited || visiting,
    }));
  }, [visiting, setSeen, now]);

  const expired =
    seen.firstShownAt !== null &&
    now - seen.firstShownAt > MARKETING_NEW_DAYS * DAY_MS;
  if (seen.visited || visiting || expired) return null;

  // The icon rail has no room for the word beside the icon.
  if (rail) {
    return (
      <span
        role="img"
        aria-label={t("app.nav.marketing.new")}
        className="bg-ui-tag-blue-icon ring-ui-bg-subtle block size-2 rounded-full ring-2"
      />
    );
  }

  return (
    <Badge size="2xsmall" color="blue">
      {t("app.nav.marketing.new")}
    </Badge>
  );
};
