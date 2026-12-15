import { BellAlert } from "@medusajs/icons";
import { Button, Text, clx, toast, usePrompt } from "@medusajs/ui";
import { ListSkeleton, NoRecords } from "@repo/ui/common-components";
import { IconCalendarTime } from "@tabler/icons-react";
import { type FC, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence } from "motion/react";
import { AnimatedItem, useNewItems } from "@/components/animated-list";
import {
  useCancelFollowup,
  useConversationFollowups,
  type FollowupListResponseDto,
} from "@/hooks/api/followups";
import { ToneIcon } from "@/routes/customers/customer-detail/components/tone-icon";
import type { FollowupHighlight } from "@/routes/conversations/types";
import { formatCountdown, formatDayTime } from "@/utils/formatters";

interface Props {
  conversationId: string;
  onViewMessage?: (messageId: string) => void;
  highlight?: FollowupHighlight;
}

// How long the ring stays on the reminder the operator asked to see.
const HIGHLIGHT_MS = 1500;
// A request older than this is stale: reopening the panel later stays calm.
const HIGHLIGHT_FRESH_MS = 5000;

export function FollowupsSection({
  conversationId,
  onViewMessage,
  highlight,
}: Props) {
  const { t } = useTranslation();
  const { followups, isPending, isError } =
    useConversationFollowups(conversationId);

  const isNew = useNewItems(
    useMemo(
      () =>
        isPending || isError ? undefined : followups.map((f) => f.followupId),
      [followups, isPending, isError],
    ),
  );

  if (isPending)
    return <ListSkeleton label={t("general.loading")} rowCount={2} />;

  if (isError) {
    return (
      <Text size="small" className="text-ui-fg-error">
        {t("general.loadFailed")}
      </Text>
    );
  }

  if (followups.length === 0) {
    return (
      <NoRecords
        size="small"
        title={t("conversations.customer.panel.followups.empty")}
        message={t("conversations.customer.panel.followups.emptyHint")}
        icon={<IconCalendarTime />}
      />
    );
  }

  return (
    // Each item's padding leaves room for the highlight shadow (the folding
    // section would clip it) and spaces the items, so a leaving one closes
    // its gap smoothly.
    <ul className="-mx-1 -mb-1 flex flex-col">
      <AnimatePresence initial={false}>
        {followups.map((followup) => (
          <AnimatedItem
            key={followup.followupId}
            variant="row"
            // Staff only cancel here: a new reminder came from the bot.
            flash={isNew(followup.followupId)}
            className="p-1"
          >
            <FollowupItem
              followup={followup}
              onViewMessage={onViewMessage}
              highlightedAt={
                highlight?.followupId === followup.followupId
                  ? highlight.at
                  : undefined
              }
            />
          </AnimatedItem>
        ))}
      </AnimatePresence>
    </ul>
  );
}

const FollowupItem: FC<{
  followup: FollowupListResponseDto;
  onViewMessage?: (messageId: string) => void;
  highlightedAt?: number;
}> = ({ followup, onViewMessage, highlightedAt }) => {
  const { t, i18n } = useTranslation();
  const cancel = useCancelFollowup();
  const confirm = usePrompt();
  const ref = useRef<HTMLDivElement>(null);
  const [highlighted, setHighlighted] = useState(false);
  const { triggerMessageId } = followup;
  const soon = followup.firesInMinutes < 60;
  const countdown = formatCountdown(followup.scheduledAt, i18n.language);

  useEffect(() => {
    if (!highlightedAt || Date.now() - highlightedAt > HIGHLIGHT_FRESH_MS)
      return;

    ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    setHighlighted(true);

    const timer = window.setTimeout(() => setHighlighted(false), HIGHLIGHT_MS);

    return () => window.clearTimeout(timer);
  }, [highlightedAt]);

  const handleCancel = async () => {
    const confirmed = await confirm({
      title: t("followups.list.cancel.confirm.title"),
      description: t("conversations.customer.panel.followups.cancelConfirm", {
        when: formatDayTime(followup.scheduledAt, i18n.language),
      }),
      variant: "danger",
      confirmText: t("followups.list.cancel.confirm.confirmButton"),
      cancelText: t("actions.cancel"),
    });

    if (!confirmed) return;

    // The row leaves at once (optimistic) and unmounts before the answer,
    // so per-call mutate callbacks would never run: await the promise.
    try {
      await cancel.mutateAsync(followup.followupId);
      toast.success(t("followups.list.cancel.success"));
    } catch {
      toast.error(t("followups.list.cancel.error"));
    }
  };

  return (
    <div
      ref={ref}
      data-highlighted={highlighted || undefined}
      className="border-ui-border-base bg-ui-bg-base data-[highlighted]:shadow-borders-interactive-with-active flex flex-col gap-y-2 rounded-lg border px-3 py-2.5 transition-[box-shadow,border-color] duration-300 ease-out data-[highlighted]:border-transparent data-[highlighted]:duration-200"
    >
      <div className="flex items-center gap-x-2.5">
        <ToneIcon tone="orange">
          <BellAlert />
        </ToneIcon>
        <Text size="small" weight="plus" className="min-w-0 flex-1 truncate">
          {formatDayTime(followup.scheduledAt, i18n.language)}
        </Text>
        {countdown && (
          <Text
            size="xsmall"
            className={clx(
              "shrink-0",
              soon ? "text-ui-tag-orange-text" : "text-ui-fg-subtle",
            )}
          >
            {countdown}
          </Text>
        )}
      </div>
      {/* Lined up under the time, past the icon (24px) and its gap. */}
      <Text
        size="small"
        className="text-ui-fg-subtle border-ui-border-strong ml-8.5 line-clamp-3 border-l-2 pl-2.5"
      >
        {followup.prompt}
      </Text>
      <div className="ml-8.5 flex items-center justify-between gap-x-2">
        <Button
          type="button"
          variant="secondary"
          size="small"
          disabled={!triggerMessageId}
          onClick={() => triggerMessageId && onViewMessage?.(triggerMessageId)}
        >
          {t("conversations.customer.panel.followups.viewMessage")}
        </Button>
        <Button
          type="button"
          variant="transparent"
          size="small"
          // Text ends where the countdown above ends.
          className="text-ui-fg-error -mr-2"
          disabled={cancel.isPending}
          onClick={handleCancel}
        >
          {t("conversations.customer.panel.followups.cancel")}
        </Button>
      </div>
    </div>
  );
};
