import { patchQueries } from "@/libs/optimistic";
import { queryKeysFactory } from "@/libs/query-factory";
import {
  type CustomerMarketingSummaryResponseDto,
  customerWorkspaceControllerEraseV1,
  customerWorkspaceControllerGetV1,
  customerWorkspaceControllerListV1,
  customerWorkspaceControllerUpdateV1,
  exportWorkspaceControllerCustomerV1,
  type CustomerEraseResponseDto,
} from "@repo/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { conversationQueryKeys } from "./conversations";
import { useWorkspace } from "./workspace";

export const CUSTOMER_QUERY_KEY = "customer" as const;

export type CustomerGetResponseDto = {
  id: string;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  language?: string | null;
  notes?: string | null;
  profileSummary?: string | null;
  mergedIntoCustomerId?: string | null;
  // Details the agent saved (set_customer_field), by key.
  metadata?: Record<string, string> | null;
  // Marketing labels, on list rows only.
  marketing?: CustomerMarketingSummaryResponseDto;
  // Tag ids, on list rows only.
  tagIds?: string[];
  // Latest message time and channel platforms, on list rows only.
  lastMessageAt?: string | null;
  channels?: string[];
  createdAt: string;
  updatedAt?: string;
};

export type CustomerUpdateRequestDto = {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  language?: string | null;
  notes?: string | null;
  profileSummary?: string | null;
};

export type CustomerListQuery = {
  page?: number;
  perPage?: number;
  search?: string;
  // Comma-separated tag ids: customers with any of them.
  tag?: string;
  // Comma-separated label values.
  stage?: string;
  permission?: string;
  dormant?: boolean;
  // A source id: its own customers and those of its codes.
  source?: string;
  // Đến từ: comma-separated arrival kinds, any arrival ever.
  arrival?: string;
  // Đến qua: one Khách đến từ row as KIND:key.
  arrivalSource?: string;
};

export const customerQueryKeys = {
  ...queryKeysFactory<typeof CUSTOMER_QUERY_KEY, CustomerListQuery>(
    CUSTOMER_QUERY_KEY,
  ),
};

export const useCustomers = (
  query: CustomerListQuery = {},
  options?: { enabled?: boolean },
) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;

  const { data, ...rest } = useQuery({
    queryKey: customerQueryKeys.list(query),
    enabled: !!slug && options?.enabled !== false,
    queryFn: () =>
      customerWorkspaceControllerListV1({
        path: { workspace: slug! },
        query,
      }).then((res) => res.data),
  });

  return {
    ...rest,
    customers: (data?.data as CustomerGetResponseDto[] | undefined) ?? [],
    count: data?._metadata?.pagination?.total ?? 0,
  };
};

export const useCustomer = (id: string | undefined | null) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;

  const { data, ...rest } = useQuery({
    queryKey: customerQueryKeys.detail(id ?? ""),
    enabled: !!slug && !!id,
    queryFn: () =>
      customerWorkspaceControllerGetV1({
        path: { workspace: slug!, id: id! },
      }).then((res) => res.data?.data as CustomerGetResponseDto),
  });

  return { ...rest, customer: data as CustomerGetResponseDto | undefined };
};

export const useUpdateCustomer = (id: string | undefined | null) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: CustomerUpdateRequestDto) =>
      customerWorkspaceControllerUpdateV1({
        path: { workspace: slug!, id: id! },
        body,
        throwOnError: true,
      }).then((res) => res.data?.data as CustomerGetResponseDto),
    // The new details show at once; a failed save puts the old ones back.
    onMutate: async (body) => ({
      rollback: await patchQueries<CustomerGetResponseDto>(
        queryClient,
        [...customerQueryKeys.details(), id],
        (customer) => ({ ...customer, ...body }),
      ),
    }),
    onError: (_error, _body, context) => context?.rollback(),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: [...customerQueryKeys.details(), id],
      }),
  });
};

export type CustomerErasureSummary = CustomerEraseResponseDto;

/** Everything stored about one customer, for a data subject request. */
export const useExportCustomer = (id: string | undefined | null) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;

  return useMutation({
    mutationFn: () =>
      exportWorkspaceControllerCustomerV1({
        path: { workspace: slug!, id: id! },
        throwOnError: true,
      }).then((res) => res.data.data),
  });
};

/** Permanently deletes the customer with all conversations and messages. */
export const useEraseCustomer = (id: string | undefined | null) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      customerWorkspaceControllerEraseV1({
        path: { workspace: slug!, id: id! },
        throwOnError: true,
      }).then((res) => res.data.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: conversationQueryKeys.all });
    },
  });
};
