import {
  canImportHistory,
  ImportStatus,
} from "@/components/account-history-import";
import { Text, Tooltip } from "@medusajs/ui";
import type { AccountListResponseDto } from "@repo/client";
import { Meter } from "@repo/ui/components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = Pick<AccountListResponseDto, "type" | "historyImport">;

/** The "Nhập tin" column: where the channel's old-message import is. */
export const AccountImportCell: FC<Props> = ({ type, historyImport }) => {
  const { t, i18n } = useTranslation();

  if (!historyImport || !canImportHistory(type)) {
    return <Text className="text-ui-fg-muted">-</Text>;
  }

  const { status, done, total, newCustomers } = historyImport;
  const number = (value: number) => value.toLocaleString(i18n.language);

  if (total === null) return <ImportStatus status={status} />;

  return (
    <Tooltip
      content={
        <div className="flex w-48 flex-col gap-y-2 py-1">
          <Text size="xsmall" className="tabular-nums">
            {t("accounts.historyImport.progress", {
              done: number(done),
              total: number(total),
            })}
          </Text>
          <Meter
            value={done}
            max={Math.max(total, 1)}
            aria-label={t("accounts.historyImport.title")}
          >
            <Meter.Track className="h-1.5 w-full">
              <Meter.Indicator />
            </Meter.Track>
          </Meter>
          <Text size="xsmall" className="text-ui-fg-subtle">
            {t("accounts.historyImport.newCustomers", {
              count: newCustomers,
              value: number(newCustomers),
            })}
          </Text>
        </div>
      }
    >
      <span>
        <ImportStatus status={status} />
      </span>
    </Tooltip>
  );
};
