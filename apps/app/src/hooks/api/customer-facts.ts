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
import { keepRowKey, patchQueries, tempId } from "@/libs/optimistic";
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

type Facts = CustomerFactGetResponseDto[];

// Every fact change shows at once, is undone if the save fails, and is
// checked against the server when it settles.
const useFactsCache = (customerId: string | undefined | null) => {
  const queryClient = useQueryClient();
  const key = customerFactQueryKeys.byCustomer(customerId ?? "");

  return {
    queryClient,
    patch: (update: (facts: Facts) => Facts) =>
      patchQueries<Facts>(queryClient, key, update),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
    key,
  };
};

export const useCreateCustomerFact = (
  customerId: string | undefined | null,
) => {
  const { workspace } = useWorkspace();
  const cache = useFactsCache(customerId);

  return useMutation({
    mutationFn: (body: CustomerFactCreateRequestDto) =>
      customerFactWorkspaceControllerCreateV1({
        path: { workspace: workspace!.slug, id: customerId! },
        body,
        throwOnError: true,
      }).then((res) => res.data.data),
    onMutate: async (body) => {
      const id = tempId();
      const now = new Date().toISOString();
      const rollback = await cache.patch((facts) => [
        ...facts,
        {
          id,
          kind: body.kind,
          text: body.text,
          source: "STAFF",
          createdAt: now,
        },
      ]);
      return { rollback, id };
    },
    onSuccess: (fact, _body, context) => {
      if (!fact || !context) return;
      keepRowKey(fact.id, context.id);
      cache.queryClient.setQueryData<Facts>(cache.key, (facts) =>
        facts?.map((f) => (f.id === context.id ? fact : f)),
      );
    },
    onError: (_error, _variables, context) => context?.rollback(),
    onSettled: cache.onSettled,
  });
};

export const useUpdateCustomerFact = (
  customerId: string | undefined | null,
) => {
  const { workspace } = useWorkspace();
  const cache = useFactsCache(customerId);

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
    onMutate: async ({ factId, ...body }) => ({
      rollback: await cache.patch((facts) =>
        facts.map((f) =>
          f.id === factId
            ? { ...f, ...body, updatedAt: new Date().toISOString() }
            : f,
        ),
      ),
    }),
    onError: (_error, _variables, context) => context?.rollback(),
    onSettled: cache.onSettled,
  });
};

export const useDeleteCustomerFact = (
  customerId: string | undefined | null,
) => {
  const { workspace } = useWorkspace();
  const cache = useFactsCache(customerId);

  return useMutation({
    mutationFn: (factId: string) =>
      customerFactWorkspaceControllerRemoveV1({
        path: { workspace: workspace!.slug, id: customerId!, factId },
        throwOnError: true,
      }),
    onMutate: async (factId) => ({
      rollback: await cache.patch((facts) =>
        facts.filter((f) => f.id !== factId),
      ),
    }),
    onError: (_error, _variables, context) => context?.rollback(),
    onSettled: cache.onSettled,
  });
};
