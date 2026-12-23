import { useKnowledgeGaps } from "@/hooks/api/knowledge-gaps";
import { ROUTES } from "@/routes/constants";
import { Button, Text, clx } from "@medusajs/ui";
import { useAbility } from "@repo/auth";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { QUICK_FILTER_ICONS } from "../constants";

const { Icon, tone } = QUICK_FILTER_ICONS.openGap;

/**
 * Dạy bot (Doop 03a, 03b): a question from this chat the bot couldn't
 * answer, with the Bổ sung kiến thức form one tap away, filled in with it.
 */
export const TeachBotCard: FC<{ conversationId: string }> = ({
  conversationId,
}) => {
  const { t } = useTranslation();
  const { search } = useLocation();
  const canTeach = useAbility().can("manage", "KNOWLEDGE_BASE");
  const { data: gaps } = useKnowledgeGaps(conversationId, {
    enabled: canTeach,
  });
  const [gap, ...more] = gaps ?? [];

  if (!canTeach || !gap) return null;

  return (
    <section
      aria-label={t("conversations.teachBot.title")}
      className="bg-ui-bg-base shadow-borders-base my-2 flex items-center gap-x-3 rounded-lg px-3.5 py-2.5"
    >
      <span
        aria-hidden
        className={clx(
          "flex size-8 shrink-0 items-center justify-center rounded-md",
          tone,
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <Text size="small" leading="compact" weight="plus">
          {t("conversations.teachBot.title")}
        </Text>
        <div className="flex min-w-0 items-center gap-x-1.5">
          <Text
            size="small"
            leading="compact"
            className="text-ui-fg-subtle truncate"
          >
            {gap.question}
          </Text>
          {more.length > 0 && (
            <Text size="xsmall" className="text-ui-fg-muted shrink-0">
              +{more.length}
            </Text>
          )}
        </div>
      </div>
      <Button size="small" variant="secondary" className="shrink-0" asChild>
        <Link
          to={{ pathname: ROUTES.KnowledgeGaps, search }}
          // The form closes back to this chat with the list's filters.
          state={{ restore_params: new URLSearchParams(search).toString() }}
        >
          {t("conversations.teachBot.action")}
        </Link>
      </Button>
    </section>
  );
};
