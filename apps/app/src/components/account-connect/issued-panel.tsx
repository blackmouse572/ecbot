import { CopyField } from "@/routes/accounts/account-create/components/account-create-form/copy-field";
import { apiChannelEndpoint } from "./api-channel-endpoint";
import { embedSnippet } from "./embed-snippet";
import { KakaoOpenBuilderSteps } from "./kakao-open-builder-steps";
import { Alert, Button, Heading, Label, Text } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import type { Issued } from "./issued";

/**
 * The one-time view of an eccho-issued channel's credentials, shared by the
 * accounts create wizard's final step and the agent builder's website card.
 */
export function IssuedPanel({
  issued,
  doneLabel,
  onDone,
}: {
  issued: Issued;
  /** The button label; defaults to Close. */
  doneLabel?: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex w-full max-w-[720px] flex-col gap-y-6">
      <div>
        <Heading>{t("accounts.create.provision.issuedTitle")}</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          {/* A widget key sits in the page source, so there is nothing to
              keep secret; only API channel credentials are shown once. */}
          {issued.kind === "API_CHANNEL"
            ? t("accounts.create.provision.issuedDescription")
            : issued.kind === "KAKAO_CHANNEL"
              ? t("accounts.kakao.issuedDescription")
              : t("accounts.create.provision.websiteWidget.issuedDescription")}
        </Text>
      </div>

      {issued.kind === "API_CHANNEL" ? (
        <>
          <Alert variant="warning">
            {t("accounts.create.provision.apiChannel.secretWarning")}
          </Alert>
          <CopyField
            label={t("accounts.create.provision.apiChannel.endpointLabel")}
            value={apiChannelEndpoint()}
            hint={t("accounts.create.provision.apiChannel.endpointHint")}
          />
          <CopyField
            label={t("accounts.create.provision.apiChannel.accountKeyLabel")}
            value={issued.accountKey}
            hint={t("accounts.create.provision.apiChannel.accountKeyHint")}
          />
          <CopyField
            label={t("accounts.create.provision.apiChannel.secretLabel")}
            value={issued.signingSecret}
            hint={t("accounts.create.provision.apiChannel.secretHint")}
          />
        </>
      ) : issued.kind === "KAKAO_CHANNEL" ? (
        <>
          <CopyField
            label={t("accounts.kakao.skillUrlLabel")}
            value={issued.skillUrl}
            hint={t("accounts.kakao.skillUrlHint")}
          />
          <div className="flex flex-col gap-y-2">
            <Label size="xsmall" weight="plus">
              {t("accounts.kakao.stepsTitle")}
            </Label>
            <KakaoOpenBuilderSteps />
          </div>
        </>
      ) : (
        <>
          <CopyField
            label={t("accounts.create.provision.websiteWidget.keyLabel")}
            value={issued.widgetKey}
          />
          <CopyField
            label={t("accounts.create.provision.websiteWidget.snippetLabel")}
            value={embedSnippet(issued.widgetKey)}
            hint={`${t("accounts.create.provision.websiteWidget.snippetHint")} ${t("accounts.create.provision.websiteWidget.snippetOptionsHint")}`}
            lang="html"
          />
        </>
      )}

      <div>
        <Button type="button" onClick={onDone}>
          {doneLabel ?? t("actions.close")}
        </Button>
      </div>
    </div>
  );
}
