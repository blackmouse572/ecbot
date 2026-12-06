import { AccountTypeCell } from "@/routes/accounts/accounts-list/components/account-list-table/account-type-cell";
import { getAvatarFallback } from "@/components/utils/avatar-fallback";
import { Avatar, Container, StatusBadge, Text, Tooltip } from "@medusajs/ui";
import type { AccountLinkSkippedPageResponseDto } from "@repo/client";
import { useTranslation } from "react-i18next";
import { LINKED_ELSEWHERE_TOOLTIP } from "./constants";

/** An account left unconnected (another workspace has it, or the plan is
 * full), shown as not connected here. */
export function SkippedPageCard({
  page,
}: {
  page: AccountLinkSkippedPageResponseDto;
}) {
  const { t } = useTranslation();
  const workspace = page.workspace?.name;
  // Personal Facebook logins have no unlink action of their own; only their
  // Pages do, and removing the last Page removes the login.
  const isLogin = page.type === "FACEBOOK_ACCOUNT";
  const planLimit = page.reason === "PLAN_LIMIT";
  const tooltip = planLimit
    ? "accounts.link.success.planLimit"
    : LINKED_ELSEWHERE_TOOLTIP[isLogin ? "login" : "page"];
  return (
    <Container className="flex gap-4 items-center">
      <Avatar
        src={page.avatar}
        size="large"
        fallback={getAvatarFallback(page.name)}
      />
      <div className="flex flex-col justify-center gap-0.5 flex-1">
        <Text size="base" className="truncate">
          {page.name}
        </Text>
        <AccountTypeCell type={page.type} />
        {planLimit && (
          <Text size="xsmall" className="text-ui-fg-error">
            {t("accounts.link.success.planLimitShort")}
          </Text>
        )}
        {workspace && (
          <Text size="xsmall" className="text-ui-fg-error">
            {t("accounts.link.success.linkedElsewhereIn", { workspace })}
          </Text>
        )}
      </div>
      <Tooltip content={t(tooltip)}>
        <StatusBadge color="red" className="h-fit shrink-0 cursor-help">
          {t("accounts.link.success.failed")}
        </StatusBadge>
      </Tooltip>
    </Container>
  );
}
