import {
  useMfaDisable,
  useMfaEnable,
  useMfaRegenerateRecoveryCodes,
  useMfaSetup,
  type AuthMfaSetupResponseDto,
} from "@/hooks/api/mfa";
import { Button, Container, Heading, Switch, Text, toast } from "@medusajs/ui";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { MfaCredentialsForm } from "./mfa-credentials-form";
import { MfaRecoveryCodes } from "./mfa-recovery-codes";
import { MfaSetupPanel } from "./mfa-setup-panel";
import type { ProfileGeneralSectionProps } from "./profile-general-section";

type Step =
  | { name: "idle" }
  | { name: "confirm-password" }
  | { name: "setup"; setup: AuthMfaSetupResponseDto; password: string }
  | { name: "recovery"; codes: string[] }
  | { name: "regenerate" }
  | { name: "disable" };

export const ProfileMfaSection: FC<ProfileGeneralSectionProps> = ({ user }) => {
  const { t } = useTranslation(undefined, { keyPrefix: "profile.mfa" });
  const setup = useMfaSetup();
  const enableMfa = useMfaEnable();
  const regenerate = useMfaRegenerateRecoveryCodes();
  const disable = useMfaDisable();
  const [step, setStep] = useState<Step>({ name: "idle" });
  const enabled = user.mfaEnabled;
  const toIdle = () => setStep({ name: "idle" });

  // The switch shows where the open step leads; flipping it again cancels.
  const checked = enabled
    ? step.name !== "disable"
    : step.name === "confirm-password" || step.name === "setup";
  // No cancelling while a request runs: it would finish anyway, and an enable
  // would go through with its recovery codes never shown.
  const busy =
    setup.isPending ||
    enableMfa.isPending ||
    regenerate.isPending ||
    disable.isPending;

  const onToggle = () => {
    if (step.name !== "idle") return toIdle();
    setStep(enabled ? { name: "disable" } : { name: "confirm-password" });
  };

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between gap-x-4 px-6 py-4 max-sm:px-4">
        <div>
          <Heading id="mfa-heading">{t("domain")}</Heading>
          <Text className="text-ui-fg-subtle" size="small">
            {t("description")}
          </Text>
        </div>
        <div className="flex shrink-0 items-center gap-x-3">
          {enabled && step.name === "idle" && (
            <Button
              variant="secondary"
              size="small"
              onClick={() => setStep({ name: "regenerate" })}
            >
              {t("actions.regenerate")}
            </Button>
          )}
          <Switch
            aria-labelledby="mfa-heading"
            checked={checked}
            disabled={busy || step.name === "recovery"}
            onCheckedChange={onToggle}
          />
        </div>
      </div>

      {step.name === "confirm-password" && (
        <MfaCredentialsForm
          description={t("setup.confirmPassword")}
          submitLabel={t("actions.continue")}
          isPending={setup.isPending}
          onSubmit={async ({ password }) =>
            setStep({
              name: "setup",
              setup: await setup.mutateAsync(password),
              password,
            })
          }
          onCancel={toIdle}
        />
      )}
      {step.name === "setup" && (
        <MfaSetupPanel
          setup={step.setup}
          password={step.password}
          enable={enableMfa}
          onEnabled={(codes) => setStep({ name: "recovery", codes })}
          onCancel={toIdle}
        />
      )}
      {step.name === "recovery" && (
        <MfaRecoveryCodes codes={step.codes} onDone={toIdle} />
      )}
      {step.name === "regenerate" && (
        <MfaCredentialsForm
          description={t("regenerate.description")}
          submitLabel={t("actions.createCodes")}
          withCode
          isPending={regenerate.isPending}
          onSubmit={async (body) => {
            const { recoveryCodes } = await regenerate.mutateAsync(body);
            toast.success(t("success.regenerated"));
            setStep({ name: "recovery", codes: recoveryCodes });
          }}
          onCancel={toIdle}
        />
      )}
      {step.name === "disable" && (
        <MfaCredentialsForm
          description={t("disable.description")}
          submitLabel={t("actions.disable")}
          withCode
          danger
          isPending={disable.isPending}
          onSubmit={async (body) => {
            await disable.mutateAsync(body);
            toast.success(t("success.disabled"));
            toIdle();
          }}
          onCancel={toIdle}
        />
      )}
    </Container>
  );
};
