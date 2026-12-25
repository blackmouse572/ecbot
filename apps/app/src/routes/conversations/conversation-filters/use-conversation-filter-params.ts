import { useSearchParams } from "react-router-dom";

import { CONVERSATION_FILTER_PREFIX } from "../conversation-list/conversation-list-filters";
import { QUICK_FILTER_PARAMS } from "../constants";
import type { FilterSource, QuickFilter } from "../types";

const QUICK_FILTERS = Object.keys(QUICK_FILTER_PARAMS) as QuickFilter[];
const param = (key: string) => `${CONVERSATION_FILTER_PREFIX}_${key}`;
const SOURCE_PARAMS = {
  account: param("account"),
  chatbot: param("chatbot"),
} as const;

const isOn = (params: URLSearchParams, quick: QuickFilter) => {
  const { key, value } = QUICK_FILTER_PARAMS[quick];
  return params.get(param(key)) === value;
};

/** Lọc nhanh and the picked channel or agent, kept in the list's URL so a
 * link (Hôm nay's Chờ bạn) or a reload opens the same list. Each is a single
 * pick: tapping the picked item again clears it, and so does Tất cả. */
export const useConversationFilterParams = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const quick = QUICK_FILTERS.find((q) => isOn(searchParams, q)) ?? null;
  const account = searchParams.get(SOURCE_PARAMS.account);
  const chatbot = searchParams.get(SOURCE_PARAMS.chatbot);
  const source: FilterSource | null = account
    ? { kind: "account", id: account }
    : chatbot
      ? { kind: "chatbot", id: chatbot }
      : null;

  const update = (change: (next: URLSearchParams) => void) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        change(next);
        return next;
      },
      { replace: true },
    );

  const toggleQuick = (picked: QuickFilter) =>
    update((next) => {
      const wasOn = isOn(next, picked);
      for (const q of QUICK_FILTERS) {
        if (isOn(next, q)) next.delete(param(QUICK_FILTER_PARAMS[q].key));
      }
      if (!wasOn) {
        const { key, value } = QUICK_FILTER_PARAMS[picked];
        next.set(param(key), value);
      }
    });

  const toggleSource = (picked: FilterSource | null) =>
    update((next) => {
      const wasOn =
        !!picked && next.get(SOURCE_PARAMS[picked.kind]) === picked.id;
      next.delete(SOURCE_PARAMS.account);
      next.delete(SOURCE_PARAMS.chatbot);
      if (picked && !wasOn) next.set(SOURCE_PARAMS[picked.kind], picked.id);
    });

  // Tất cả: drop the section's pick, leaving the other filters as they are.
  const clearQuick = () =>
    update((next) => {
      for (const q of QUICK_FILTERS) {
        if (isOn(next, q)) next.delete(param(QUICK_FILTER_PARAMS[q].key));
      }
    });

  const clearSource = (kind: FilterSource["kind"]) =>
    update((next) => next.delete(SOURCE_PARAMS[kind]));

  return { quick, source, toggleQuick, toggleSource, clearQuick, clearSource };
};
