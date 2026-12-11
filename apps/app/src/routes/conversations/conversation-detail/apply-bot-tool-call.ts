import type { QueryClient } from "@tanstack/react-query";
import { conversationQueryKeys } from "@/hooks/api/conversations";
import { customerMarketingQueryKeys } from "@/hooks/api/customer-marketing";
import {
  customerTagAssignmentQueryKeys,
  type CustomerTagAssignmentGetResponseDto,
} from "@/hooks/api/customer-tag-assignments";
import {
  customerTagQueryKeys,
  type CustomerTagGetResponseDto,
} from "@/hooks/api/customer-tags";
import { customerQueryKeys } from "@/hooks/api/customers";
import {
  followupQueryKeys,
  type FollowupListResponseDto,
} from "@/hooks/api/followups";
import { orderQueryKeys } from "@/hooks/api/order-query-keys";
import type { ChatToolCall } from "@/types/chat-message";

type Context = { conversationId: string; customerId?: string | null };

/** Profile fields `update_customer_profile` takes (apps/ai system_tools.py). */
const PROFILE_FIELDS = ["name", "phone", "email", "language"] as const;

const sameName = (a: string, b: unknown) =>
  typeof b === "string" && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Shows on the page what a bot's built-in tool just did on the server: the
 * change is written straight into the cache where the call says enough, then
 * the affected queries are refetched to match the server.
 */
export function applyBotToolCall(
  qc: QueryClient,
  call: ChatToolCall,
  { conversationId, customerId }: Context,
): void {
  if (call.status !== "success") return;
  const refresh = (queryKey: readonly unknown[]) =>
    void qc.invalidateQueries({ queryKey });
  // The customer can be created by this very call (anonymous channels), and
  // a handoff tag pauses the bot: both live on the conversation.
  const refreshConversation = () =>
    refresh([...conversationQueryKeys.details(), conversationId]);

  switch (call.toolName) {
    case "apply_customer_tag":
    case "remove_customer_tag": {
      if (!customerId) return refreshConversation();
      const key = customerTagAssignmentQueryKeys.byCustomer(customerId);
      const tag = qc
        .getQueryData<CustomerTagGetResponseDto[]>(customerTagQueryKeys.list())
        ?.find((t) => sameName(t.name, call.args.name));
      if (tag) {
        qc.setQueryData<CustomerTagAssignmentGetResponseDto[]>(key, (rows) => {
          if (!rows) return rows;
          const others = rows.filter((r) => r.tag.id !== tag.id);
          return call.toolName === "remove_customer_tag"
            ? others
            : [
                ...others,
                {
                  id: `bot-${call.invocationId}`,
                  tag,
                  createdAt: new Date().toISOString(),
                },
              ];
        });
      }
      refresh(key);
      if (!tag || tag.triggersHandoff) refreshConversation();
      return;
    }
    case "cancel_followup": {
      const id = call.args.followup_id;
      qc.setQueryData<{ data?: FollowupListResponseDto[] }>(
        followupQueryKeys.byConversation(conversationId),
        (page) =>
          page && {
            ...page,
            data: page.data?.filter((f) => f.followupId !== id),
          },
      );
      return refresh(followupQueryKeys.all);
    }
    case "schedule_followup":
      return refresh(followupQueryKeys.all);
    case "update_customer_profile": {
      if (!customerId) return refreshConversation();
      const patch = Object.fromEntries(
        PROFILE_FIELDS.flatMap((f) =>
          typeof call.args[f] === "string" ? [[f, call.args[f]]] : [],
        ),
      );
      const key = [...customerQueryKeys.details(), customerId];
      qc.setQueriesData<Record<string, unknown>>(
        { queryKey: key },
        (customer) => customer && { ...customer, ...patch },
      );
      refresh(key);
      // The inbox names the chat after the customer.
      return refreshConversation();
    }
    case "record_order":
      return refresh(orderQueryKeys.lists());
    case "set_customer_field":
      if (!customerId) return refreshConversation();
      return refresh([...customerQueryKeys.details(), customerId]);
    case "set_marketing_permission":
      if (!customerId) return refreshConversation();
      return refresh([...customerMarketingQueryKeys.details(), customerId]);
  }
}
