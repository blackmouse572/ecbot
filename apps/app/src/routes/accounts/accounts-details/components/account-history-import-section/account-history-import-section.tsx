import {
  canImportHistory,
  DEFAULT_HISTORY_IMPORT_DAYS,
  HISTORY_IMPORT_DAYS,
  type HistoryImportDays,
  ImportStatus,
} from "@/components/account-history-import";
import { useStartHistoryImport } from "@/hooks/api";
import { useDate } from "@/hooks/use-date";
import {
  Button,
  Container,
  Divider,
  Heading,
  Select,
  Text,
  toast,
} from "@medusajs/ui";
import type { AccountGetDetailResponseDto } from "@repo/client";
import { Section, SectionRow } from "@repo/ui/common-components";
import { Meter } from "@repo/ui/components";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  item: Pick<AccountGetDetailResponseDto, "id" | "type" | "historyImport">;
};

/** Sidebar card under the Agent card: the channel's old-message import. */
export const AccountHistoryImportSection: FC<Props> = ({ item }) => {
  const { t, i18n } = useTranslation();
  const { getFullDate } = useDate();

  if (!canImportHistory(item.type)) return null;

  const historyImport = item.historyImport;
  const number = (value: number) => value.toLocaleString(i18n.language);

  return (
    <Container className="p-0">
      <div className="flex flex-col gap-y-1 p-6 py-4">
        <Heading>{t("accounts.historyImport.title")}</Heading>
        {!historyImport && (
          <Text size="small" className="text-ui-fg-subtle">
            {t("accounts.historyImport.empty")}
          </Text>
        )}
      </div>
      <Divider variant="dashed" />
      {historyImport ? (
        <Section variant="spaced">
          <SectionRow
            title={t("fields.status")}
            value={<ImportStatus status={historyImport.status} />}
          />
          {historyImport.total !== null && (
            <SectionRow
              title={t("accounts.historyImport.fields.progress")}
              value={
                <Meter
                  value={historyImport.done}
                  max={Math.max(historyImport.total, 1)}
                  aria-label={t("accounts.historyImport.fields.progress")}
                  className="w-full flex-row items-center gap-x-2"
                >
                  <Meter.Track className="h-1.5 flex-1">
                    <Meter.Indicator />
                  </Meter.Track>
                  <Text size="small" className="tabular-nums">
                    {number(historyImport.done)} / {number(historyImport.total)}
                  </Text>
                </Meter>
              }
            />
          )}
          <SectionRow
            title={t("accounts.historyImport.fields.range")}
            value={t("accounts.historyImport.range", {
              count: historyImport.days,
              since: getFullDate(new Date(historyImport.since)),
            })}
          />
          <SectionRow
            title={t("accounts.historyImport.fields.newCustomers")}
            value={number(historyImport.newCustomers)}
          />
          <SectionRow
            title={t("accounts.historyImport.fields.messages")}
            value={number(historyImport.messages)}
          />
          <SectionRow
            title={t("accounts.historyImport.fields.startedAt")}
            value={
              historyImport.startedAt
                ? getFullDate({
                    date: new Date(historyImport.startedAt),
                    includeTime: true,
                  })
                : null
            }
          />
        </Section>
      ) : null}
      {(!historyImport || historyImport.status === "FAILED") && (
        <StartImport accountId={item.id} />
      )}
    </Container>
  );
};

const StartImport: FC<{ accountId: string }> = ({ accountId }) => {
  const { t } = useTranslation();
  const [days, setDays] = useState<HistoryImportDays>(
    DEFAULT_HISTORY_IMPORT_DAYS,
  );
  const { mutate, isPending } = useStartHistoryImport();

  const handleStart = () =>
    mutate(
      { accountId, days },
      {
        onSuccess: () => toast.success(t("accounts.historyImport.started")),
        onError: () => toast.error(t("accounts.historyImport.startFailed")),
      },
    );

  return (
    <div className="flex items-center gap-x-2 px-6 py-4">
      <Select
        size="small"
        value={String(days)}
        onValueChange={(value) => setDays(Number(value) as HistoryImportDays)}
      >
        <Select.Trigger
          className="flex-1"
          aria-label={t("accounts.create.import.daysLabel")}
        >
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          {HISTORY_IMPORT_DAYS.map((value) => (
            <Select.Item key={value} value={String(value)}>
              {t("accounts.create.import.days", { count: value })}
            </Select.Item>
          ))}
        </Select.Content>
      </Select>
      <Button
        size="small"
        variant="secondary"
        isLoading={isPending}
        onClick={handleStart}
      >
        {t("accounts.historyImport.start")}
      </Button>
    </div>
  );
};
