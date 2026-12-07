import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { AccountActions } from "@/routes/accounts/accounts-list/components/account-list-table";
import { AccountStatusCell } from "@/routes/accounts/accounts-list/components/account-list-table/account-status-cell";
import { useUpdateRepliesPaused } from "@/hooks/api/accounts";
import { useUISound } from "@/modules/sound";
import { Container, Heading, Label, Switch, Text } from "@medusajs/ui";
import type { AccountGetDetailResponseDto } from "@repo/client";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

type AccountGeneralSectionProps = {
  item: AccountGetDetailResponseDto;
};

export const AccountGeneralSection = ({ item }: AccountGeneralSectionProps) => {
  const navigate = useNavigate();
  const { workspaceSlug } = useWorkspaceParams();
  const { t } = useTranslation();
  const setPaused = useUpdateRepliesPaused(item.id);
  const playSound = useUISound();
  const isOn = !item.repliesPaused;
  const switchId = `account-replies-${item.id}`;

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div className="flex flex-col gap-y-1">
          <Heading>{item.name}</Heading>
          <Text size="small" leading="compact" className="text-ui-fg-muted">
            {item.link}
          </Text>
        </div>
        <div className="flex items-center gap-x-4">
          <AccountStatusCell
            status={item.status}
            failing={!!item.sendFailingSince}
            repliesPaused={item.repliesPaused}
          />
          {item.status === "ACTIVE" && (
            <div className="flex items-center gap-x-2">
              <Switch
                id={switchId}
                checked={isOn}
                disabled={setPaused.isPending}
                onCheckedChange={() =>
                  setPaused.mutate(isOn, {
                    onSuccess: () => !isOn && playSound("toggle-on"),
                  })
                }
              />
              <Label htmlFor={switchId} size="small">
                {t("accounts.details.repliesToggle")}
              </Label>
            </div>
          )}
          <AccountActions
            item={item}
            onUnlinked={() =>
              navigate(`/${workspaceSlug}/${ROUTES.Accounts}`, {
                replace: true,
              })
            }
          />
        </div>
      </div>
    </Container>
  );
};
