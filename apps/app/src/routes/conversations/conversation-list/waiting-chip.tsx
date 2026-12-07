import { usePausedConversationsCount } from "@/hooks/api/conversations";
import { Button } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import {
  CONVERSATION_FILTER_PREFIX,
  CONVERSATION_WAITING_PARAM,
} from "./conversation-list-filters";

const PARAM = `${CONVERSATION_FILTER_PREFIX}_${CONVERSATION_WAITING_PARAM}`;

/** Chờ bạn: conversations with the bot off, waiting for a person. Same count
 * as the sidebar badge on Hội thoại. */
export const WaitingChip = () => {
  const { t } = useTranslation();
  const count = usePausedConversationsCount();
  const [searchParams, setSearchParams] = useSearchParams();
  const active = searchParams.get(PARAM) === "1";

  if (!count && !active) return null;

  const toggle = () =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (active) next.delete(PARAM);
        else next.set(PARAM, "1");
        return next;
      },
      { replace: true },
    );

  return (
    <Button
      type="button"
      size="small"
      variant={active ? "primary" : "secondary"}
      aria-pressed={active}
      onClick={toggle}
      className="rounded-full"
    >
      {t("conversations.list.filter.waiting")}
      {count > 0 && (
        <span className="bg-ui-tag-orange-bg text-ui-tag-orange-text rounded-full px-1.5 text-xs tabular-nums">
          {count}
        </span>
      )}
    </Button>
  );
};
