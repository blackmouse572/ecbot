import { RouteFocusModal } from "@/components/modals";
import { useMarketingSend } from "@/hooks/api/marketing-sends";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { FormSkeleton } from "@repo/ui/common-components";
import { useTranslation } from "react-i18next";
import { Navigate, useSearchParams } from "react-router-dom";
import { CustomSendForm } from "./components/custom-send-form";

/**
 * Tạo tuỳ chỉnh: a send to customers the shop picks by conditions. With
 * ?from=, Nhân bản fills it in from that send.
 */
export const MarketingSendCustom = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const [params] = useSearchParams();
  const from = params.get("from") ?? "";
  const { send, isLoading, isError, error } = useMarketingSend(
    workspaceSlug,
    from,
  );

  if (isError) {
    throw error;
  }

  // A Gửi nhanh send is copied where it was made.
  if (send?.preset) {
    return (
      <Navigate
        replace
        to={`/${workspaceSlug}/${ROUTES.Marketing}/send/${send.preset}?from=${send.id}`}
      />
    );
  }

  return (
    <RouteFocusModal>
      {from && (isLoading || !send) ? (
        <>
          <RouteFocusModal.Header>
            <RouteFocusModal.Title asChild>
              <span className="sr-only">{t("marketing.custom.title")}</span>
            </RouteFocusModal.Title>
          </RouteFocusModal.Header>
          <RouteFocusModal.Body className="p-6">
            <FormSkeleton label={t("general.loading")} />
          </RouteFocusModal.Body>
        </>
      ) : (
        <CustomSendForm copy={send} />
      )}
    </RouteFocusModal>
  );
};
