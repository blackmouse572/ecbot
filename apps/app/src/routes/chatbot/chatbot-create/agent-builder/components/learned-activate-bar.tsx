import { PlatformIconStack } from "@/components/platform-icon/platform-icon-stack";
import type { AccountType } from "@/components/platform-icon/platform-icon";
import { Button, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import type { LinkedAccountRef } from "../builder-state";

type Props = {
  linkedAccounts: LinkedAccountRef[];
  onActivate: () => void;
  activating: boolean;
};

/** L4: only the name is required, so a learned draft can go live any time. */
export const LearnedActivateBar: FC<Props> = ({
  linkedAccounts,
  onActivate,
  activating,
}) => {
  const { t } = useTranslation();
  return (
    <div className="border-ui-border-base bg-ui-bg-base animate-reveal border-t px-4 py-3 md:px-8">
      <div className="mx-auto flex w-full max-w-[616px] items-center justify-between gap-x-4">
        <div className="flex min-w-0 items-center gap-2">
          {linkedAccounts.length > 0 && (
            <>
              <PlatformIconStack
                types={linkedAccounts.map((a) => a.type as AccountType)}
              />
              <Text size="small" className="text-ui-fg-subtle truncate">
                {t("agentBuilder.learn.activateFor", {
                  count: linkedAccounts.length,
                })}
              </Text>
            </>
          )}
        </div>
        <Button
          size="small"
          className="shrink-0"
          onClick={onActivate}
          isLoading={activating}
        >
          {t("agentBuilder.learn.activate")}
        </Button>
      </div>
    </div>
  );
};
