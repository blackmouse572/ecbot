import { queryKeysFactory } from "@/libs/query-factory";
import {
  customerArrivalWorkspaceControllerListForConversationV1,
  customerArrivalWorkspaceControllerListForCustomerV1,
  type CustomerArrivalGetResponseDto,
} from "@repo/client";
import { useQuery } from "@tanstack/react-query";
import { useWorkspace } from "./workspace";

export type { CustomerArrivalGetResponseDto };

export const customerArrivalQueryKeys = queryKeysFactory("customer-arrivals");

/** Where a customer came from, every chat, newest first. */
export const useCustomerArrivals = (customerId: string | undefined | null) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;

  const { data, ...rest } = useQuery({
    queryKey: customerArrivalQueryKeys.detail(customerId ?? "", {
      of: "customer",
    }),
    enabled: !!slug && !!customerId,
    queryFn: () =>
      customerArrivalWorkspaceControllerListForCustomerV1({
        path: { workspace: slug!, id: customerId! },
        throwOnError: true,
      }).then((res) => res.data.data),
  });

  return { ...rest, arrivals: data ?? [] };
};

/** Where one chat came from, newest first. */
export const useConversationArrivals = (
  conversationId: string | undefined | null,
) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;

  const { data, ...rest } = useQuery({
    queryKey: customerArrivalQueryKeys.detail(conversationId ?? "", {
      of: "conversation",
    }),
    enabled: !!slug && !!conversationId,
    queryFn: () =>
      customerArrivalWorkspaceControllerListForConversationV1({
        path: { workspace: slug!, id: conversationId! },
        throwOnError: true,
      }).then((res) => res.data.data),
  });

  return { ...rest, arrivals: data ?? [] };
};
