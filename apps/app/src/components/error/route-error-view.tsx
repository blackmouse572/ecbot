import { ExclamationCircle } from "@medusajs/icons";
import { Button, Text } from "@medusajs/ui";
import { IconError404 } from "@tabler/icons-react";
import { format } from "date-fns";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

type RouteErrorViewProps = {
  /** HTTP status of the failure; picks the wording. */
  status?: number;
  /** The API's own code, shown small for support. */
  code?: number;
};

/**
 * What a page shows in place of its content when it fails: what went wrong,
 * that the rest of the app still works, and a way back or to try again.
 * It renders inside the shell, so the sidebar and breadcrumb stay.
 */
export const RouteErrorView: FC<RouteErrorViewProps> = ({ status, code }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  // When it failed, for a support message; fixed at the first render.
  const [time] = useState(() => format(new Date(), "HH:mm"));

  const kind =
    status === 404 ? "notFound" : status === 403 ? "forbidden" : "failed";
  // A page opened straight from a link has no history to go back to.
  const canGoBack = (window.history.state?.idx ?? 0) > 0;

  return (
    <div
      data-page-error={kind}
      className="flex size-full min-h-[60vh] items-center justify-center px-6 py-10"
    >
      <div className="flex max-w-md flex-col items-center gap-y-4 text-center">
        <div className="bg-ui-bg-base shadow-borders-base text-ui-fg-subtle flex size-12 items-center justify-center rounded-xl">
          {kind === "notFound" ? (
            <IconError404 size={20} />
          ) : (
            <ExclamationCircle />
          )}
        </div>
        <div className="flex flex-col gap-y-1">
          <Text size="large" leading="compact" weight="plus">
            {t(`errorBoundary.page.${kind}Title`)}
          </Text>
          <Text size="small" className="text-ui-fg-subtle text-balance">
            {t(`errorBoundary.page.${kind}Message`)}
          </Text>
        </div>
        <div className="flex items-center gap-x-2">
          <Button
            size="small"
            variant="secondary"
            onClick={() => (canGoBack ? navigate(-1) : navigate("/"))}
          >
            {t("actions.back")}
          </Button>
          {kind !== "notFound" && (
            <Button
              size="small"
              variant="primary"
              // A new navigation to the same page runs its loaders again and
              // clears the error.
              onClick={() =>
                navigate(`${location.pathname}${location.search}`, {
                  replace: true,
                })
              }
            >
              {t("actions.tryAgain")}
            </Button>
          )}
        </div>
        {code !== undefined && (
          <Text size="xsmall" className="text-ui-fg-muted font-mono">
            {t("errorBoundary.page.reference", { code, time })}
          </Text>
        )}
      </div>
    </div>
  );
};
