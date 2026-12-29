import { getAvatarFallback } from "@/components/utils/avatar-fallback";
import type { AccountLinkCandidateResponseDto } from "@/hooks/api";
import { AccountTypeCell } from "@/routes/accounts/accounts-list/components/account-list-table/account-type-cell";
import {
  Avatar,
  Checkbox,
  clx,
  StatusBadge,
  Text,
  Tooltip,
} from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { LINKED_ELSEWHERE_TOOLTIP } from "./constants";

type Props = {
  candidate: AccountLinkCandidateResponseDto;
  checked: boolean;
  /** The plan has no channel left for one more pick. */
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
};

/** One channel of the Chọn kênh step: tick it, or see why it can't be. */
export const PickChannelRow: FC<Props> = ({
  candidate,
  checked,
  disabled,
  onCheckedChange,
}) => {
  const { t } = useTranslation();
  const available = candidate.state === "AVAILABLE";
  const elsewhere = candidate.state === "LINKED_ELSEWHERE";
  const dimmed = elsewhere || (available && disabled && !checked);
  const id = `pick-${candidate.externalId}`;
  const workspace = candidate.workspace?.name;

  return (
    <label
      htmlFor={available ? id : undefined}
      className={clx(
        "flex items-center gap-x-3 px-4 py-3 transition-colors duration-150 ease-out",
        available && !dimmed && "cursor-pointer hover:bg-ui-bg-base-hover",
        checked && "bg-ui-bg-highlight hover:bg-ui-bg-highlight-hover",
      )}
    >
      <span className="flex size-5 shrink-0 items-center justify-center">
        {available && (
          <Checkbox
            id={id}
            checked={checked}
            disabled={disabled && !checked}
            onCheckedChange={(value) => onCheckedChange(value === true)}
          />
        )}
      </span>
      <Avatar
        src={candidate.avatar}
        className={clx(dimmed && "opacity-50")}
        fallback={getAvatarFallback(candidate.name)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Text
          size="small"
          weight="plus"
          className={clx("truncate", dimmed && "text-ui-fg-muted")}
        >
          {candidate.name}
        </Text>
        <AccountTypeCell type={candidate.type} />
      </div>
      {candidate.state === "LINKED_HERE" && (
        <StatusBadge color="green" className="shrink-0">
          {t("accounts.create.pick.linkedHere")}
        </StatusBadge>
      )}
      {elsewhere && (
        <Tooltip
          content={
            workspace
              ? t("accounts.link.success.linkedElsewhereIn", { workspace })
              : t(LINKED_ELSEWHERE_TOOLTIP.page)
          }
        >
          <StatusBadge color="red" className="shrink-0 cursor-help">
            {t("accounts.link.success.failed")}
          </StatusBadge>
        </Tooltip>
      )}
    </label>
  );
};
