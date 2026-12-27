import {
  useInstanceAdmin,
  useUpdateInstanceSignUp,
} from "@/hooks/api/instance";
import {
  Container,
  Heading,
  Label,
  StatusBadge,
  Switch,
  Text,
  toast,
} from "@medusajs/ui";
import { SingleColumnPageSkeleton } from "@repo/ui/common-components";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { SERVER_STATUS_ROWS } from "./constants";

/**
 * Settings › Máy chủ này › Đăng ký và truy cập: who can create an account on
 * this self-hosted server, and which optional services it has.
 */
export const ServerAccess = () => {
  const { t } = useTranslation(undefined, {
    keyPrefix: "settings.server.access",
  });
  const switchId = useId();
  const { instance, isLoading, isError } = useInstanceAdmin();
  const updateSignUp = useUpdateInstanceSignUp();

  if (isLoading) {
    return <SingleColumnPageSkeleton sections={2} />;
  }

  if (isError || !instance) {
    throw new Error("Could not load the server settings");
  }

  const onSignUpChange = async (open: boolean) => {
    try {
      await updateSignUp.mutateAsync(open);
      toast.success(t("saved"));
    } catch {
      toast.error(t("saveFailed"));
    }
  };

  return (
    <div className="flex flex-col gap-y-3">
      <Container className="flex flex-col gap-y-1 px-6 py-4">
        <Heading>{t("title")}</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          {t("description")}
        </Text>
      </Container>

      <Container className="flex items-start gap-x-3 px-6 py-4">
        <Switch
          id={switchId}
          checked={instance.signUpOpen}
          disabled={updateSignUp.isPending}
          onCheckedChange={(open) => void onSignUpChange(open)}
          className="mt-0.5 shrink-0"
        />
        <div className="flex flex-col">
          <Label htmlFor={switchId} size="small" weight="plus">
            {t("signUp.label")}
          </Label>
          <Text size="small" className="text-ui-fg-subtle">
            {t("signUp.description")}
          </Text>
        </div>
      </Container>

      <Container className="divide-y p-0">
        <div className="px-6 py-4">
          <Heading level="h2">{t("status.title")}</Heading>
        </div>
        <ul className="divide-y">
          {SERVER_STATUS_ROWS.map(({ key, field, Icon }) => (
            <li key={key} className="flex items-center gap-x-3 px-6 py-4">
              <Icon
                size={18}
                stroke={1.5}
                aria-hidden
                className="text-ui-fg-subtle shrink-0"
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <Text size="small" weight="plus" leading="compact">
                  {t(`status.rows.${key}.title`)}
                </Text>
                <Text size="small" className="text-ui-fg-subtle">
                  {t(`status.rows.${key}.description`)}
                </Text>
              </div>
              {instance[field] ? (
                <StatusBadge color="green">{t("status.ready")}</StatusBadge>
              ) : (
                <StatusBadge color="grey">{t("status.missing")}</StatusBadge>
              )}
            </li>
          ))}
        </ul>
      </Container>
    </div>
  );
};
