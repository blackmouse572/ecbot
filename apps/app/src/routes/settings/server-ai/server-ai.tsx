import {
  type AiProviderResponseDto,
  useAiFeatures,
  useAiProviders,
} from "@/hooks/api/ai-providers";
import { Plus } from "@medusajs/icons";
import { Button, Container, Heading, Text } from "@medusajs/ui";
import { SingleColumnPageSkeleton } from "@repo/ui/common-components";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AddAiProviderDialog,
  AiProviderList,
} from "../../setup/components/ai-provider";
import { AiFeatureRow } from "./components/ai-feature-row";
import { AI_FEATURE_ROWS } from "./constants";

/**
 * Settings › Máy chủ này › AI: the providers this server uses, added with
 * the same dialog as first-run setup, and how each AI feature runs now.
 */
export const ServerAi = () => {
  const { t } = useTranslation(undefined, {
    keyPrefix: "settings.server.ai",
  });
  const { t: tRoot } = useTranslation();
  const providers = useAiProviders();
  const features = useAiFeatures();
  const [dialog, setDialog] = useState<{
    open: boolean;
    provider?: AiProviderResponseDto;
  }>({ open: false });

  if (providers.isLoading || features.isLoading) {
    return <SingleColumnPageSkeleton sections={2} />;
  }

  const byJob = new Map(features.features.map((row) => [row.job, row]));
  const nameOf = (slug?: string) =>
    providers.providers.find((provider) => provider.slug === slug)?.name;

  return (
    <div className="flex flex-col gap-y-3">
      <Heading level="h1" className="animate-text-rise">
        {t("title")}
      </Heading>

      <Container className="animate-reveal divide-y p-0">
        <div className="flex items-center justify-between gap-x-3 px-6 py-4">
          <Heading level="h2">{t("providers.title")}</Heading>
          <Button
            size="small"
            variant="secondary"
            onClick={() => setDialog({ open: true })}
          >
            <Plus />
            {t("providers.add")}
          </Button>
        </div>
        {providers.isError ? (
          <LoadError
            text={t("providers.loadError")}
            retry={tRoot("actions.tryAgain")}
            onRetry={() => void providers.refetch()}
          />
        ) : providers.providers.length ? (
          <AiProviderList
            providers={providers.providers}
            onEdit={(provider) => setDialog({ open: true, provider })}
          />
        ) : (
          <Text size="small" className="text-ui-fg-subtle px-6 py-4">
            {t("providers.empty")}
          </Text>
        )}
      </Container>

      <Container
        className="animate-reveal divide-y p-0"
        style={{ animationDelay: "80ms" }}
      >
        <div className="px-6 py-4">
          <Heading level="h2">{t("features.title")}</Heading>
        </div>
        {features.isError ? (
          <LoadError
            text={t("features.loadError")}
            retry={tRoot("actions.tryAgain")}
            onRetry={() => void features.refetch()}
          />
        ) : (
          <ul className="divide-y">
            {AI_FEATURE_ROWS.map(({ job, Icon }) => (
              <AiFeatureRow
                key={job}
                job={job}
                Icon={Icon}
                feature={byJob.get(job)}
                extract={byJob.get("EXTRACT_MODEL")}
                providerName={nameOf(byJob.get(job)?.provider)}
              />
            ))}
          </ul>
        )}
      </Container>

      <AddAiProviderDialog
        open={dialog.open}
        provider={dialog.provider}
        onOpenChange={(open) => setDialog((current) => ({ ...current, open }))}
      />
    </div>
  );
};

const LoadError = ({
  text,
  retry,
  onRetry,
}: {
  text: string;
  retry: string;
  onRetry: () => void;
}) => (
  <div className="flex items-center justify-between gap-x-3 px-6 py-4">
    <Text size="small" className="text-ui-fg-subtle">
      {text}
    </Text>
    <Button size="small" variant="secondary" onClick={onRetry}>
      {retry}
    </Button>
  </div>
);
