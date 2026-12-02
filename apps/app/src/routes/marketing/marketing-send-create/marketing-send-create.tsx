import { RouteDrawer } from "@/components/modals";
import type { MarketingOverviewTodoDto } from "@/hooks/api/marketing-overview";
import { useMarketingSend } from "@/hooks/api/marketing-sends";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Heading } from "@medusajs/ui";
import { FormSkeleton, NoRecords } from "@repo/ui/common-components";
import { useTranslation } from "react-i18next";
import { useParams, useSearchParams } from "react-router-dom";
import { TODO_STAGE } from "../constants";
import { SendForm } from "./components/send-form";

type Preset = MarketingOverviewTodoDto["key"];

const isPreset = (value?: string): value is Preset =>
  !!value && Object.hasOwn(TODO_STAGE, value);

/**
 * Gửi theo giai đoạn: one "Việc nên làm" row opens this drawer. Ecbot has
 * picked the customers and drafts the text; the shop reads, edits and sends.
 * With ?from=, Nhân bản fills in that send's text instead.
 */
export const MarketingSendCreate = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { preset } = useParams<{ preset: string }>();
  const [params] = useSearchParams();
  const from = params.get("from") ?? "";
  const { send, isLoading, isError, error } = useMarketingSend(
    workspaceSlug,
    from,
  );

  if (isError) {
    throw error;
  }

  return (
    <RouteDrawer>
      <RouteDrawer.Header>
        <RouteDrawer.Title asChild>
          <Heading>
            {isPreset(preset)
              ? t(`marketing.send.preset.${preset}.title`)
              : t("marketing.send.notFoundTitle")}
          </Heading>
        </RouteDrawer.Title>
      </RouteDrawer.Header>
      {!isPreset(preset) ? (
        <RouteDrawer.Body className="p-6">
          <NoRecords
            title={t("marketing.send.notFoundTitle")}
            message={t("marketing.send.notFoundMessage")}
          />
        </RouteDrawer.Body>
      ) : from && (isLoading || !send) ? (
        <RouteDrawer.Body className="p-6">
          <FormSkeleton label={t("general.loading")} />
        </RouteDrawer.Body>
      ) : (
        <SendForm preset={preset} copy={send} />
      )}
    </RouteDrawer>
  );
};
