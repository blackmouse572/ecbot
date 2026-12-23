import { apiChannelEndpoint } from "@/components/account-connect/api-channel-endpoint";
import { CopyField } from "@/routes/accounts/account-create/components/account-create-form/copy-field";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { useRotateApiChannelSecret } from "@/hooks/api/accounts";
import { ArrowPath, PencilSquare } from "@medusajs/icons";
import { Container, Heading, toast, usePrompt } from "@medusajs/ui";
import { useAbility } from "@repo/auth";
import type {
  AccountGetDetailResponseDto,
  AccountProvisionApiChannelResponseDto,
} from "@repo/client";
import { ActionMenu, Section, SectionRow } from "@repo/ui/common-components";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { ApiChannelSecretDrawer } from "./api-channel-secret-drawer";
import { ApiChannelUsage } from "./api-channel-usage";

type AccountApiChannelSectionProps = {
  item: AccountGetDetailResponseDto;
};

/** API_CHANNEL only — the fields a partner integration needs: endpoint, account key and callback URL. */
export const AccountApiChannelSection = ({
  item,
}: AccountApiChannelSectionProps) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspaceSlug } = useWorkspaceParams();

  const prompt = usePrompt();
  const rotateMutation = useRotateApiChannelSecret();
  // The route is guarded by UPDATE on the account.
  const canRotate = useAbility().can("update", "ACCOUNT");
  // Held only until the drawer closes: the secret is never shown again.
  const [rotated, setRotated] =
    useState<AccountProvisionApiChannelResponseDto | null>(null);

  if (item.type !== "API_CHANNEL") return null;

  const handleRotate = async () => {
    const confirmed = await prompt({
      title: t("accounts.apiChannel.rotate.confirmTitle"),
      description: t("accounts.apiChannel.rotate.confirmBody"),
      confirmText: t("accounts.apiChannel.rotate.action"),
      cancelText: t("actions.cancel"),
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      setRotated(await rotateMutation.mutateAsync(item.id));
    } catch (e) {
      console.error(e);
      toast.error(t("accounts.apiChannel.rotate.failed"));
    }
  };

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <Heading level="h2">{t("accounts.details.apiChannel.title")}</Heading>
        <ActionMenu
          groups={[
            {
              actions: [
                {
                  icon: <PencilSquare />,
                  label: t("actions.edit"),
                  onClick: () =>
                    navigate(
                      `/${workspaceSlug}/${ROUTES.Accounts}/${item.id}/callback-url/edit`,
                    ),
                },
                ...(canRotate
                  ? [
                      {
                        icon: <ArrowPath />,
                        label: t("accounts.apiChannel.rotate.action"),
                        onClick: handleRotate,
                      },
                    ]
                  : []),
              ],
            },
          ]}
        />
      </div>
      <Section variant="spaced">
        <SectionRow
          title={t("accounts.details.apiChannel.callbackLabel")}
          value={
            item.callbackUrl ? (
              <span className="break-all font-mono text-xs">
                {item.callbackUrl}
              </span>
            ) : (
              "-"
            )
          }
        />
      </Section>
      {item.accountKey && (
        <div className="flex flex-col gap-y-4 px-6 py-4">
          <CopyField
            label={t("accounts.create.provision.apiChannel.endpointLabel")}
            value={apiChannelEndpoint()}
            hint={t("accounts.create.provision.apiChannel.endpointHint")}
          />
          <CopyField
            label={t("accounts.details.apiChannel.accountKeyLabel")}
            value={item.accountKey}
            hint={t("accounts.details.apiChannel.accountKeyHint")}
          />
        </div>
      )}
      {item.accountKey && (
        <ApiChannelUsage
          accountId={item.id}
          accountKey={item.accountKey}
          callbackUrl={item.callbackUrl}
          onRotate={canRotate ? handleRotate : undefined}
        />
      )}
      <ApiChannelSecretDrawer
        rotated={rotated}
        onClose={() => setRotated(null)}
      />
    </Container>
  );
};
