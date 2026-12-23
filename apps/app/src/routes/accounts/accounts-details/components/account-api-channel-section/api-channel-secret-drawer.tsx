import { ApiChannelTestCommand } from "@/components/account-connect/api-channel-test-command";
import { CopyField } from "@/routes/accounts/account-create/components/account-create-form/copy-field";
import { Badge, Button, Checkbox, Drawer, Label, Text } from "@medusajs/ui";
import type { AccountProvisionApiChannelResponseDto } from "@repo/client";
import { useEffect, useState, type FC } from "react";
import { useTranslation } from "react-i18next";

type ApiChannelSecretDrawerProps = {
  /** The channel with its new secret; null keeps the drawer closed. */
  rotated: AccountProvisionApiChannelResponseDto | null;
  onClose: () => void;
};

/**
 * The one-time view of a new signing secret. Like a new API key's drawer, it
 * can't be closed until the secret is copied or marked as saved.
 */
export const ApiChannelSecretDrawer: FC<ApiChannelSecretDrawerProps> = ({
  rotated,
  onClose,
}) => {
  const { t } = useTranslation();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSaved(false);
  }, [rotated]);

  const close = () => saved && onClose();

  return (
    <Drawer open={!!rotated} onOpenChange={(next) => !next && close()}>
      <Drawer.Content
        onInteractOutside={(e) => !saved && e.preventDefault()}
        onEscapeKeyDown={(e) => !saved && e.preventDefault()}
      >
        <Drawer.Header>
          <Drawer.Title>{t("accounts.apiChannel.rotate.title")}</Drawer.Title>
        </Drawer.Header>
        <Drawer.Body className="flex flex-col gap-y-4 overflow-y-auto">
          {rotated && (
            <>
              <Badge size="small" color="orange" className="self-start">
                {t("accounts.apiChannel.secretOnce")}
              </Badge>
              <CopyField
                label={t("accounts.create.provision.apiChannel.secretLabel")}
                value={rotated.signingSecret}
                onCopied={() => setSaved(true)}
              />
              <ApiChannelTestCommand
                label={t("accounts.apiChannel.rotate.testLabel")}
                accountKey={rotated.accountKey}
                secret={rotated.signingSecret}
                onCopied={() => setSaved(true)}
              />
              <div className="flex items-center gap-x-2">
                <Checkbox
                  id="api-channel-secret-saved"
                  checked={saved}
                  onCheckedChange={(checked) => setSaved(checked === true)}
                />
                <Label htmlFor="api-channel-secret-saved" size="small">
                  {t("accounts.apiChannel.rotate.saved")}
                </Label>
              </div>
            </>
          )}
        </Drawer.Body>
        <Drawer.Footer>
          <div className="flex items-center justify-end gap-x-3">
            {!saved && (
              <Text size="small" className="text-ui-fg-subtle">
                {t("accounts.apiChannel.rotate.savedRequired")}
              </Text>
            )}
            <Button
              type="button"
              variant="primary"
              size="small"
              disabled={!saved}
              onClick={close}
            >
              {t("settings.clientCredentials.reveal.done")}
            </Button>
          </div>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  );
};
