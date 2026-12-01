import {
  DEFAULT_HISTORY_IMPORT_DAYS,
  HISTORY_IMPORT_DAYS,
  type HistoryImportDays,
} from "@/components/account-history-import";
import { useStartHistoryImport } from "@/hooks/api";
import { Button, Heading, RadioGroup, Select, Text, toast } from "@medusajs/ui";
import { IconInbox, IconRobotOff, IconUsersGroup } from "@tabler/icons-react";
import { useState, type FC, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { LinkableAccount } from "./linkable-accounts";

type Choice = "fresh" | "import";

type Props = {
  /** The new channels that can import old messages; never empty. */
  accounts: LinkableAccount[];
  onDone: () => void;
};

const InfoRow: FC<{ icon: ReactNode; title: string; meta: string }> = ({
  icon,
  title,
  meta,
}) => (
  <div className="flex items-start gap-x-3">
    <span className="mt-0.5 shrink-0 text-ui-fg-muted">{icon}</span>
    <div className="flex min-w-0 flex-col">
      <Text size="small" weight="plus" leading="compact">
        {title}
      </Text>
      <Text size="small" className="text-ui-fg-subtle">
        {meta}
      </Text>
    </div>
  </div>
);

/**
 * Connect dialog step before Agent: start with an empty inbox, or import the
 * Page's recent conversations. The import runs in the background once the
 * channel has an agent.
 */
export const ImportStep: FC<Props> = ({ accounts, onDone }) => {
  const { t } = useTranslation();
  const [choice, setChoice] = useState<Choice>("fresh");
  const [days, setDays] = useState<HistoryImportDays>(
    DEFAULT_HISTORY_IMPORT_DAYS,
  );
  const { mutateAsync } = useStartHistoryImport();
  // One mutation's isPending tracks only its latest call, not the whole batch.
  const [submitting, setSubmitting] = useState(false);

  const handleContinue = async () => {
    if (submitting) return;
    if (choice === "import") {
      setSubmitting(true);
      const results = await Promise.allSettled(
        accounts.map((account) => mutateAsync({ accountId: account.id, days })),
      );
      setSubmitting(false);
      if (results.some((result) => result.status === "rejected")) {
        toast.error(t("accounts.create.import.failed"));
      }
    }
    onDone();
  };

  return (
    <div className="flex w-full max-w-[720px] flex-col gap-y-8">
      <div className="flex items-start justify-between gap-x-4">
        <div>
          <Heading>{t("accounts.create.import.title")}</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {t("accounts.create.import.description")}
          </Text>
        </div>
        <Button
          type="button"
          className="shrink-0"
          isLoading={submitting}
          onClick={handleContinue}
        >
          {t("actions.continued")}
        </Button>
      </div>

      <RadioGroup
        value={choice}
        onValueChange={(value) => setChoice(value as Choice)}
        className="flex flex-col gap-3"
      >
        <RadioGroup.ChoiceBox
          value="fresh"
          label={t("accounts.create.import.fresh.label")}
          description={t("accounts.create.import.fresh.description")}
        />
        <RadioGroup.ChoiceBox
          value="import"
          label={t("accounts.create.import.history.label")}
          description={t("accounts.create.import.history.description")}
        />
      </RadioGroup>

      {choice === "import" && (
        <div className="flex flex-col gap-y-4">
          <div className="flex items-center gap-x-3">
            <Text size="small" weight="plus" id="import-days-label">
              {t("accounts.create.import.daysLabel")}
            </Text>
            <Select
              value={String(days)}
              onValueChange={(value) =>
                setDays(Number(value) as HistoryImportDays)
              }
            >
              <Select.Trigger
                className="w-[220px]"
                aria-labelledby="import-days-label"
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
          </div>
          <div className="flex flex-col gap-y-3 rounded-md p-3 shadow-borders-base">
            <InfoRow
              icon={<IconInbox size={16} />}
              title={t("accounts.create.import.info.pages", {
                count: accounts.length,
                names: accounts.map((account) => account.name).join(", "),
              })}
              meta={t("accounts.create.import.info.pagesMeta")}
            />
            <InfoRow
              icon={<IconRobotOff size={16} />}
              title={t("accounts.create.import.info.noReply")}
              meta={t("accounts.create.import.info.noReplyMeta")}
            />
            <InfoRow
              icon={<IconUsersGroup size={16} />}
              title={t("accounts.create.import.info.plan")}
              meta={t("accounts.create.import.info.planMeta")}
            />
          </div>
        </div>
      )}
    </div>
  );
};
