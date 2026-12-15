import {
  useCustomerFacts,
  useDeleteCustomerFact,
  type CustomerFactGetResponseDto,
} from "@/hooks/api/customer-facts";
import { AnimatedItem, useNewItems } from "@/components/animated-list";
import { readApiError } from "@/libs/api-error";
import { isTempId, rowKey } from "@/libs/optimistic";
import { useAbility } from "@repo/auth";
import { Plus } from "@medusajs/icons";
import { Heading, IconButton, Text, toast, usePrompt } from "@medusajs/ui";
import { NoRecords, Skeleton } from "@repo/ui/common-components";
import { IconBrain } from "@tabler/icons-react";
import { AnimatePresence } from "motion/react";
import { useMemo, useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { FACT_KINDS, FACT_MAX } from "./constants";
import { FactDrawer } from "./fact-drawer";
import { FactRow } from "./fact-row";

type Props = {
  customerId: string;
  // A fact whose message is loaded in the open thread links to it.
  onViewMessage?: (messageId: string) => void;
  hasMessage?: (messageId: string) => boolean;
};

const KEY = "conversations.customer.panel.facts";

type Editing = { fact?: CustomerFactGetResponseDto } | null;

/** "Ghi nhớ": lasting facts the bot uses when it replies to this customer. */
export const FactsSection: FC<Props> = ({
  customerId,
  onViewMessage,
  hasMessage,
}) => {
  const { t } = useTranslation();
  const prompt = usePrompt();
  const canEdit = useAbility().can("update", "CUSTOMER");
  const { facts, isLoading, isError, refetch } = useCustomerFacts(customerId);
  const remove = useDeleteCustomerFact(customerId);
  const [editing, setEditing] = useState<Editing>(null);

  // Allergies first, like the bot reads them, then oldest first.
  const sorted = useMemo(
    () =>
      [...facts].sort(
        (a, b) =>
          FACT_KINDS.indexOf(a.kind) - FACT_KINDS.indexOf(b.kind) ||
          a.createdAt.localeCompare(b.createdAt),
      ),
    [facts],
  );
  const factKeys = useMemo(
    () =>
      isLoading || isError ? undefined : facts.map((fact) => rowKey(fact.id)),
    [facts, isLoading, isError],
  );
  const isNew = useNewItems(factKeys);

  const handleDelete = async (fact: CustomerFactGetResponseDto) => {
    const confirmed = await prompt({
      title: t(`${KEY}.delete.title`, { text: fact.text }),
      description: t(`${KEY}.delete.description`),
      variant: "danger",
      confirmText: t("actions.delete"),
      cancelText: t("actions.cancel"),
    });
    if (!confirmed) return;
    // The row leaves at once; a failed delete brings it back.
    remove.mutate(fact.id, {
      onSuccess: () => toast.success(t(`${KEY}.toast.deleted`)),
      onError: (error) =>
        toast.error(readApiError(error).message ?? t(`${KEY}.toast.failed`)),
    });
  };

  const viewMessageFor = (fact: CustomerFactGetResponseDto) => {
    const messageId = fact.sourceMessageId;
    return onViewMessage && messageId && hasMessage?.(messageId)
      ? () => onViewMessage(messageId)
      : undefined;
  };

  return (
    <div className="flex flex-col gap-y-2">
      <div className="flex items-center justify-between gap-x-2">
        <div className="flex items-baseline gap-x-2">
          <Heading level="h3">{t(`${KEY}.title`)}</Heading>
          {facts.length > 0 && (
            <Text size="xsmall" className="text-ui-fg-muted tabular-nums">
              {facts.length}/{FACT_MAX}
            </Text>
          )}
        </div>
        {canEdit && !isLoading && !isError && facts.length < FACT_MAX && (
          <IconButton
            size="small"
            variant="transparent"
            onClick={() => setEditing({})}
            aria-label={t(`${KEY}.add.title`)}
          >
            <Plus />
          </IconButton>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : isError ? (
        <div className="flex items-center justify-between gap-x-2">
          <Text size="small" className="text-ui-fg-subtle">
            {t(`${KEY}.loadFailed`)}
          </Text>
          <button
            type="button"
            onClick={() => refetch()}
            className="txt-compact-small text-ui-fg-interactive"
          >
            {t("actions.tryAgain")}
          </button>
        </div>
      ) : sorted.length === 0 ? (
        <NoRecords
          size="small"
          title={t(`${KEY}.empty`)}
          message={t(`${KEY}.emptyHint`)}
          icon={<IconBrain />}
        />
      ) : (
        <ul className="bg-ui-bg-base shadow-borders-base divide-ui-border-base divide-y overflow-hidden rounded-lg">
          <AnimatePresence initial={false}>
            {sorted.map((fact) => (
              <AnimatedItem
                key={rowKey(fact.id)}
                variant="row"
                flash={isNew(rowKey(fact.id)) && !isTempId(fact.id)}
              >
                <FactRow
                  fact={fact}
                  onEdit={canEdit ? () => setEditing({ fact }) : undefined}
                  onDelete={canEdit ? () => handleDelete(fact) : undefined}
                  onViewMessage={viewMessageFor(fact)}
                />
              </AnimatedItem>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <FactDrawer
        customerId={customerId}
        fact={editing?.fact}
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
      />
    </div>
  );
};
