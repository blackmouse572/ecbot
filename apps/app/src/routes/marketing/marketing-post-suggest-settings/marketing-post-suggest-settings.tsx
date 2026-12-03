import { RouteDrawer } from "@/components/modals";
import { useMarketingPostSuggestSettings } from "@/hooks/api/marketing-posts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Heading } from "@medusajs/ui";
import { FormSkeleton } from "@repo/ui/common-components";
import { useTranslation } from "react-i18next";
import { SuggestSettingsForm } from "./suggest-settings-form";

/** Cài đặt gợi ý: when the bot writes the week's posts, and for where. */
export const MarketingPostSuggestSettings = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { settings, isLoading, isError, error } =
    useMarketingPostSuggestSettings(workspaceSlug);

  if (isError) {
    throw error;
  }

  return (
    <RouteDrawer>
      <RouteDrawer.Header>
        <RouteDrawer.Title asChild>
          <Heading>{t("marketing.suggestSettings.title")}</Heading>
        </RouteDrawer.Title>
      </RouteDrawer.Header>
      {isLoading || !settings ? (
        <RouteDrawer.Body className="p-6">
          <FormSkeleton label={t("general.loading")} />
        </RouteDrawer.Body>
      ) : (
        <SuggestSettingsForm settings={settings} />
      )}
    </RouteDrawer>
  );
};
