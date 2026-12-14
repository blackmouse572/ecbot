import {
  customerFactWorkspaceControllerCreateV1,
  customerFactWorkspaceControllerListV1,
  customerFactWorkspaceControllerRemoveV1,
  customerFactWorkspaceControllerUpdateV1,
  type CustomerFactCreateRequestDto,
  type CustomerFactGetResponseDto,
  type CustomerFactUpdateRequestDto,
} from "@repo/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeysFactory } from "@/libs/query-factory";
import { useWorkspace } from "./workspace";

export type {
  CustomerFactCreateRequestDto,
  CustomerFactGetResponseDto,
  CustomerFactUpdateRequestDto,
};

export const CUSTOMER_FACT_QUERY_KEY = "customer-fact" as const;

const baseKeys = queryKeysFactory(CUSTOMER_FACT_QUERY_KEY);

export const customerFactQueryKeys = {
  ...baseKeys,
  byCustomer: (customerId: string) =>
    [...baseKeys.all, "by-customer", customerId] as const,
};

/** What the shop remembers about one customer ("Ghi nhớ"). */
export const useCustomerFacts = (customerId: string | undefined | null) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;

  const { data, ...rest } = useQuery({
    queryKey: customerFactQueryKeys.byCustomer(customerId ?? ""),
    enabled: !!slug && !!customerId,
    queryFn: () =>
      customerFactWorkspaceControllerListV1({
        path: { workspace: slug!, id: customerId! },
        throwOnError: true,
      }).then((res) => res.data.data ?? []),
  });

  return { ...rest, facts: data ?? [] };
};

const useInvalidateFacts = (customerId: string | undefined | null) => {
  const queryClient = useQueryClient();

  return () => {
    if (customerId) {
      queryClient.invalidateQueries({
        queryKey: customerFactQueryKeys.byCustomer(customerId),
      });
    }
  };
};

export const useCreateCustomerFact = (
  customerId: string | undefined | null,
) => {
  const { workspace } = useWorkspace();
  const onSuccess = useInvalidateFacts(customerId);

  return useMutation({
    mutationFn: (body: CustomerFactCreateRequestDto) =>
      customerFactWorkspaceControllerCreateV1({
        path: { workspace: workspace!.slug, id: customerId! },
        body,
        throwOnError: true,
      }).then((res) => res.data.data),
    onSuccess,
  });
};

export const useUpdateCustomerFact = (
  customerId: string | undefined | null,
) => {
  const { workspace } = useWorkspace();
  const onSuccess = useInvalidateFacts(customerId);

  return useMutation({
    mutationFn: ({
      factId,
      ...body
    }: CustomerFactUpdateRequestDto & { factId: string }) =>
      customerFactWorkspaceControllerUpdateV1({
        path: { workspace: workspace!.slug, id: customerId!, factId },
        body,
        throwOnError: true,
      }).then((res) => res.data.data),
    onSuccess,
  });
};

export const useDeleteCustomerFact = (
  customerId: string | undefined | null,
) => {
  const { workspace } = useWorkspace();
  const onSuccess = useInvalidateFacts(customerId);

  return useMutation({
    mutationFn: (factId: string) =>
      customerFactWorkspaceControllerRemoveV1({
        path: { workspace: workspace!.slug, id: customerId!, factId },
        throwOnError: true,
      }),
    onSuccess,
  });
};
