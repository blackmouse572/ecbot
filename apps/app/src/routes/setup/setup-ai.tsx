import { useLogout } from "@/hooks/api/auth";
import {
  type AiProviderResponseDto,
  useAiProviders,
} from "@/hooks/api/ai-providers";
import { useAiSetupRequired } from "@/hooks/use-ai-setup-required";
import { Plus } from "@medusajs/icons";
import { Button, Text } from "@medusajs/ui";
import { CircularLoading } from "@repo/ui/common-components";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useNavigate } from "react-router-dom";
import { AddAiProviderDialog, AiProviderList } from "./components/ai-provider";
import { SetupLayout } from "./components/setup-layout";
import { SetupPanel } from "./components/setup-panel";
import { SETUP_AI_PANEL_ROWS } from "./constants";

/**
 * Step 2 of a self-hosted server's first run: the owner adds at least one AI
 * provider. There is no skip: Tiếp tục unlocks once every text job has a
 * working provider.
 */
function SetupAiPage() {
  const { t } = useTranslation(undefined, { keyPrefix: "app.setup.ai" });
  const { t: tRoot } = useTranslation();
  const navigate = useNavigate();
  const logout = useLogout();
  const { applies, isLoading: checking } = useAiSetupRequired();
  const { providers, ready, isLoading, isError, refetch } = useAiProviders({
    enabled: applies,
  });
  const [dialog, setDialog] = useState<{
    open: boolean;
    provider?: AiProviderResponseDto;
  }>({ open: false });

  if (checking || (applies && isLoading)) {
    return <CircularLoading />;
  }

  if (!applies) {
    return <Navigate to="/" replace />;
  }

  return (
    <SetupLayout
      step={2}
      title={t("title")}
      description={t("description")}
      panel={
        <SetupPanel
          title={t("panel.title")}
          description={t("panel.description")}
          className="hidden lg:flex"
          rows={SETUP_AI_PANEL_ROWS.map(({ key, Icon }) => ({
            key,
            Icon,
            title: t(`panel.rows.${key}.title`),
            description: t(`panel.rows.${key}.description`),
          }))}
        />
      }
    >
      <div className="flex w-full flex-col gap-y-3">
        <div
          className="bg-ui-bg-base shadow-elevation-card-rest animate-reveal overflow-hidden rounded-lg"
          style={{ animationDelay: "80ms" }}
        >
          {isError ? (
            <div className="flex flex-col items-center gap-y-2 px-4 py-6 text-center">
              <Text size="small" className="text-ui-fg-subtle">
                {t("list.loadError")}
              </Text>
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => void refetch()}
              >
                {tRoot("actions.tryAgain")}
              </Button>
            </div>
          ) : providers.length ? (
            <AiProviderList
              providers={providers}
              onEdit={(provider) => setDialog({ open: true, provider })}
            />
          ) : (
            <Text
              size="small"
              className="text-ui-fg-subtle px-4 py-6 text-center"
            >
              {t("list.empty")}
            </Text>
          )}
        </div>
        <Button
          type="button"
          // The one thing to do while the list is empty.
          variant={providers.length ? "secondary" : "primary"}
          className="animate-reveal w-full"
          style={{ animationDelay: "120ms" }}
          onClick={() => setDialog({ open: true })}
        >
          <Plus />
          {t("add")}
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!ready}
          className="animate-reveal mt-3 w-full"
          style={{ animationDelay: "160ms" }}
          onClick={() => navigate("/", { replace: true })}
        >
          {t("continue")}
        </Button>
        {providers.length > 0 && !ready && (
          <Text
            size="xsmall"
            className="text-ui-fg-subtle animate-reveal text-center"
          >
            {t("notReady")}
          </Text>
        )}
        {/* The step can't be skipped, but an owner without a key at hand
            shouldn't be stuck in the tab. */}
        <Button
          type="button"
          size="small"
          variant="transparent"
          className="text-ui-fg-muted animate-reveal self-center"
          style={{ animationDelay: "200ms" }}
          onClick={() => void logout()}
        >
          {t("signOut")}
        </Button>
      </div>
      <AddAiProviderDialog
        open={dialog.open}
        provider={dialog.provider}
        onOpenChange={(open) => setDialog((current) => ({ ...current, open }))}
      />
    </SetupLayout>
  );
}

export { SetupAiPage };
