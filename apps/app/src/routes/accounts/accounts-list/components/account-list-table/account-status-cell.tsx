import i18n from "@/i18n";
import { StatusBadge } from "@medusajs/ui";
import type { AccountGetDetailResponseDto } from "@repo/client";
import type { ComponentPropsWithoutRef } from "react";

type AccountStatus = AccountGetDetailResponseDto["status"];
type BadgeColor = ComponentPropsWithoutRef<typeof StatusBadge>["color"];

/** Dot colour and label per status, resolved once at module load. */
const STATUS_META: Record<AccountStatus, { color: BadgeColor; label: string }> =
  {
    ACTIVE: {
      color: "green",
      label: i18n.t("accounts.details.statuses.active.label"),
    },
    BLOCKED: {
      color: "red",
      label: i18n.t("accounts.details.statuses.blocked.label"),
    },
    INACTIVE: {
      color: "grey",
      label: i18n.t("accounts.details.statuses.inactive.label"),
    },
  };

const PAUSED_META = {
  color: "grey" as BadgeColor,
  label: i18n.t("accounts.details.statuses.paused.label"),
};

const FAILING_META = {
  color: "orange" as BadgeColor,
  label: i18n.t("accounts.details.statuses.failing.label"),
};

export type AccountStatusCellProps = {
  status: AccountStatus;
  /** The channel is connected but its sends keep failing. */
  failing?: boolean;
  /** The shop switched the bot off on this channel. */
  repliesPaused?: boolean;
};

/** Status pill for an account row. */
export const AccountStatusCell = ({
  status,
  failing,
  repliesPaused,
}: AccountStatusCellProps) => {
  const { color, label } =
    status !== "ACTIVE"
      ? STATUS_META[status]
      : failing
        ? FAILING_META
        : repliesPaused
          ? PAUSED_META
          : STATUS_META.ACTIVE;

  return <StatusBadge color={color}>{label}</StatusBadge>;
};
