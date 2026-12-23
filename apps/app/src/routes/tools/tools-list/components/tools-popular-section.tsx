import { useMarketplaceCatalog } from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ArrowRightMini } from "@medusajs/icons";
import { Button, Container, Heading } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useInstalledToolkits } from "../../hooks/use-installed-toolkits";
import {
  ToolkitCard,
  type ToolkitCardData,
} from "../../marketplace/components/toolkit-card";

const POPULAR = { page: 1, perPage: 6 };

/** The store's first apps under the tool list, so adding one is one click. */
export const ToolsPopularSection = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { catalog } = useMarketplaceCatalog(workspaceSlug, POPULAR);
  const toolkits: ToolkitCardData[] = Array.isArray(catalog) ? catalog : [];
  const store = `/${workspaceSlug}/tools/marketplace`;
  const installed = useInstalledToolkits();

  if (toolkits.length === 0) return null;

  return (
    // A phone drops the card: a small heading on the page, tiles below (08h).
    <Container className="flex flex-col gap-y-3 px-6 py-4 max-sm:gap-y-2 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none">
      <div className="flex items-center justify-between max-sm:px-1">
        <Heading level="h2" className="max-sm:txt-compact-small-plus">
          {t("tools.popular.title")}
        </Heading>
        <Button
          size="small"
          variant="transparent"
          className="max-sm:text-ui-fg-interactive"
          asChild
        >
          <Link to={store}>
            {t("tools.popular.seeAll")}
            <ArrowRightMini className="max-sm:hidden" />
          </Link>
        </Button>
      </div>
      {/* A phone keeps four small tiles: logo, name, Đã cài (Doop 08h). */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3 max-sm:[&>*:nth-child(n+5)]:hidden">
        {toolkits.map((toolkit) => (
          <ToolkitCard
            key={toolkit.slug}
            toolkit={toolkit}
            to={`${store}/${encodeURIComponent(toolkit.slug)}`}
            installed={installed.has(toolkit.slug)}
            compact
          />
        ))}
      </div>
    </Container>
  );
};
