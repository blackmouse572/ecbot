import {
  customerTagAssignmentWorkspaceControllerApplyV1,
  customerTagAssignmentWorkspaceControllerListV1,
  customerTagAssignmentWorkspaceControllerRemoveV1,
} from "@repo/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { patchQueries } from "@/libs/optimistic";
import {
  customerTagQueryKeys,
  type CustomerTagGetResponseDto,
} from "./customer-tags";
import { useWorkspace } from "./workspace";

export const CUSTOMER_TAG_ASSIGNMENT_QUERY_KEY =
  "customer-tag-assignment" as const;

export type CustomerTagAssignmentGetResponseDto = {
  id: string;
  tag: CustomerTagGetResponseDto;
  createdAt: string;
  updatedAt?: string;
};

export const customerTagAssignmentQueryKeys = {
  all: [CUSTOMER_TAG_ASSIGNMENT_QUERY_KEY] as const,
  byCustomer: (customerId: string) =>
    [CUSTOMER_TAG_ASSIGNMENT_QUERY_KEY, "by-customer", customerId] as const,
};

export const useCustomerTagAssignments = (
  customerId: string | undefined | null,
) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;

  const { data, ...rest } = useQuery({
    queryKey: customerTagAssignmentQueryKeys.byCustomer(customerId ?? ""),
    enabled: !!slug && !!customerId,
    queryFn: () =>
      customerTagAssignmentWorkspaceControllerListV1({
        path: { workspace: slug!, customerId: customerId! },
      }).then(
        (res) =>
          (res.data
            ?.data as unknown as CustomerTagAssignmentGetResponseDto[]) ?? [],
      ),
  });

  return {
    ...rest,
    assignments: data ?? [],
  };
};

export const useApplyCustomerTag = (customerId: string | undefined | null) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;
  const queryClient = useQueryClient();
  const key = customerTagAssignmentQueryKeys.byCustomer(customerId ?? "");

  return useMutation({
    mutationFn: (tagId: string) =>
      customerTagAssignmentWorkspaceControllerApplyV1({
        path: { workspace: slug!, customerId: customerId!, tagId },
        throwOnError: true,
      }).then(
        (res) =>
          res.data?.data as unknown as CustomerTagAssignmentGetResponseDto,
      ),
    // The tag shows at once; a failed save takes it off again.
    onMutate: async (tagId) => {
      const tag = queryClient
        .getQueryData<CustomerTagGetResponseDto[]>(customerTagQueryKeys.list())
        ?.find((t) => t.id === tagId);
      if (!tag) return {};
      const rollback = await patchQueries<
        CustomerTagAssignmentGetResponseDto[]
      >(queryClient, key, (rows) =>
        rows.some((r) => r.tag?.id === tagId)
          ? rows
          : [
              ...rows,
              {
                id: `tmp-${tagId}`,
                tag,
                createdAt: new Date().toISOString(),
              },
            ],
      );
      return { rollback };
    },
    onError: (_error, _tagId, context) => context?.rollback?.(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
};

export const useRemoveCustomerTag = (customerId: string | undefined | null) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;
  const queryClient = useQueryClient();
  const key = customerTagAssignmentQueryKeys.byCustomer(customerId ?? "");

  return useMutation({
    mutationFn: (tagId: string) =>
      customerTagAssignmentWorkspaceControllerRemoveV1({
        path: { workspace: slug!, customerId: customerId!, tagId },
        throwOnError: true,
      }),
    onMutate: async (tagId) => ({
      rollback: await patchQueries<CustomerTagAssignmentGetResponseDto[]>(
        queryClient,
        key,
        (rows) => rows.filter((r) => r.tag?.id !== tagId),
      ),
    }),
    onError: (_error, _tagId, context) => context?.rollback(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
};
