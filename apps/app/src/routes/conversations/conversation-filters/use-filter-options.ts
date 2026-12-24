import { useAbility } from "@repo/auth";
import { useTranslation } from "react-i18next";

import { useAccounts } from "@/hooks/api/accounts";
import { useChatbots } from "@/hooks/api/chatbot";
import { useConversationCounts } from "@/hooks/api/conversations";
import { useOrderSettings } from "@/hooks/api/orders";
import { useWorkspace } from "@/hooks/api/workspace";
import type { AccountType } from "@/components/platform-icon/platform-icon";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import type { FilterSource, QuickFilter } from "../types";

export interface QuickFilterOption {
  id: QuickFilter;
  label: string;
  count: number;
}

export interface SourceOption {
  source: FilterSource;
  label: string;
  /** Chờ bạn on this channel or agent. */
  count: number;
  /** Channels only: the platform, for the logo and the sheet's second line. */
  type?: AccountType;
  platform?: string;
  /** A channel that can't send: shown in its colour under the name. */
  problem?: { label: string; color: "red" | "orange" };
  avatar?: string | null;
}

/** What the second column (and the phone chips and sheet) offer: Lọc nhanh
 * the member can use, every channel, and the agents when there are 2 or more.
 * Counts are Chờ bạn, as on the sidebar. */
export const useFilterOptions = () => {
  const { t } = useTranslation();
  const ability = useAbility();
  const { workspace } = useWorkspace();
  const { enabled: ordersEnabled } = useOrderSettings(workspace?.slug ?? "");
  const { data: counts } = useConversationCounts();
  const { accounts } = useAccounts({ perPage: 100 } as never);
  const { chatbots } = useChatbots({ perPage: 100 } as never);

  const waitingOn = (
    list: { id: string; waiting: number }[] = [],
    id: string,
  ) => list.find((row) => row.id === id)?.waiting ?? 0;

  const quick: QuickFilterOption[] = [
    {
      id: "waiting" as const,
      label: t("conversations.list.filter.waiting"),
      count: counts?.waiting ?? 0,
    },
    ...(ordersEnabled && ability.can("read", "ORDER")
      ? [
          {
            id: "pendingOrder" as const,
            label: t("conversations.list.quick.pendingOrder"),
            count: counts?.pendingOrder ?? 0,
          },
        ]
      : []),
    ...(ability.can("read", "KNOWLEDGE_BASE")
      ? [
          {
            id: "openGap" as const,
            label: t("conversations.list.quick.openGap"),
            count: counts?.openGap ?? 0,
          },
        ]
      : []),
    {
      id: "resolved" as const,
      label: t("conversations.status.lifecycle.RESOLVED"),
      count: 0,
    },
  ];

  const channels: SourceOption[] = (accounts ?? []).map((account) => ({
    source: { kind: "account", id: account.id },
    label: account.name,
    count: waitingOn(counts?.accounts, account.id),
    type: account.type,
    platform: channelOf(account.type).label,
    problem:
      account.status === "BLOCKED"
        ? {
            label: t("accounts.details.statuses.blocked.label"),
            color: "red",
          }
        : account.status === "ACTIVE" && account.sendFailingSince
          ? {
              label: t("accounts.details.statuses.failing.label"),
              color: "orange",
            }
          : undefined,
  }));

  const agents: SourceOption[] =
    (chatbots?.length ?? 0) > 1
      ? chatbots!.map((chatbot) => ({
          source: { kind: "chatbot", id: chatbot.id },
          label: chatbot.name,
          count: waitingOn(counts?.chatbots, chatbot.id),
          avatar: chatbot.avatar,
        }))
      : [];

  return { quick, channels, agents };
};
