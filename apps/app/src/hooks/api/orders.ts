import {
  orderWorkspaceControllerCancelV1,
  orderWorkspaceControllerConfirmV1,
  orderWorkspaceControllerCreateV1,
  orderWorkspaceControllerGetV1,
  orderWorkspaceControllerImportV1,
  orderWorkspaceControllerListV1,
  orderWorkspaceControllerSettingsV1,
  orderWorkspaceControllerSummaryV1,
  orderWorkspaceControllerUpdateSettingsV1,
  orderWorkspaceControllerUpdateV1,
  type OrderCreateRequestDto,
  type OrderGetResponseDto,
  type OrderImportResponseDto,
  type OrderImportRowRequestDto,
  type OrderItemGetResponseDto,
  type OrderItemRequestDto,
  type OrderSettingsGetResponseDto,
  type OrderSettingsUpdateRequestDto,
  type OrderSummaryResponseDto,
  type OrderUpdateRequestDto,
  type OrderWorkspaceControllerListV1Data,
} from "@repo/client";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { customerQueryKeys } from "./customers";
import { navCountQueryKeys } from "./nav-counts";
import { orderQueryKeys, productGroupQueryKeys } from "./order-query-keys";

export type {
  OrderCreateRequestDto,
  OrderGetResponseDto,
  OrderImportResponseDto,
  OrderImportRowRequestDto,
  OrderItemGetResponseDto,
  OrderItemRequestDto,
  OrderSettingsGetResponseDto,
  OrderSettingsUpdateRequestDto,
  OrderSummaryResponseDto,
  OrderUpdateRequestDto,
};

export { ORDER_QUERY_KEY, orderQueryKeys } from "./order-query-keys";

export type OrderListParams = NonNullable<
  OrderWorkspaceControllerListV1Data["query"]
>;

export const orderListQueryOptions = (
  workspace: string,
  params?: OrderListParams,
) =>
  queryOptions({
    queryKey: orderQueryKeys.list({ workspace, ...params }),
    queryFn: () =>
      orderWorkspaceControllerListV1({
        path: { workspace },
        query: params,
      }).then((res) => res.data),
  });

export const orderDetailQueryOptions = (workspace: string, id: string) =>
  queryOptions({
    queryKey: orderQueryKeys.detail(id),
    queryFn: () =>
      orderWorkspaceControllerGetV1({
        path: { workspace, order: id },
      }).then((res) => res.data.data),
  });

export const useOrders = (
  workspace: string,
  params?: OrderListParams,
  options?: { enabled?: boolean },
) => {
  const { data, ...rest } = useQuery({
    ...orderListQueryOptions(workspace, params),
    enabled: !!workspace && options?.enabled !== false,
  });

  return {
    ...rest,
    // Paged responses intersect ResponsePagingDto's untyped `data`; name the row type.
    orders: (data?.data ?? []) as OrderGetResponseDto[],
    count: data?._metadata?.pagination?.total ?? 0,
  };
};

export const useOrder = (workspace: string, id: string) => {
  const { data, ...rest } = useQuery({
    ...orderDetailQueryOptions(workspace, id),
    enabled: !!workspace && !!id,
  });

  return { ...rest, order: data };
};

/**
 * "Quản lý đơn hàng trong Ecbot": off hides the Đơn hàng page. Read as on
 * until it loads, like the API's default.
 */
const orderSettingsKeys = [...orderQueryKeys.all, "settings"] as const;

const orderSettingsKey = (workspace: string) =>
  [...orderSettingsKeys, workspace] as const;

export const useOrderSettings = (workspace: string) => {
  const { data, ...rest } = useQuery({
    queryKey: orderSettingsKey(workspace),
    queryFn: () =>
      orderWorkspaceControllerSettingsV1({ path: { workspace } }).then(
        (res) => res.data.data,
      ),
    enabled: !!workspace,
    staleTime: 5 * 60_000,
  });

  return { ...rest, settings: data, enabled: data?.enabled ?? true };
};

/** Saves the switch or the code prefix; the nav and the page follow at once. */
export const useUpdateOrderSettings = (workspace: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: OrderSettingsUpdateRequestDto) =>
      orderWorkspaceControllerUpdateSettingsV1({
        path: { workspace },
        body,
      }).then((res) => res.data.data),
    onSuccess: (data) => {
      queryClient.setQueryData(orderSettingsKey(workspace), data);
      queryClient.invalidateQueries({ queryKey: navCountQueryKeys.all });
    },
  });
};

/**
 * A customer's confirmed orders added up. Keyed under the lists, so every
 * order change refreshes it.
 */
export const useCustomerOrderSummary = (
  workspace: string,
  customer: string,
) => {
  const { data, ...rest } = useQuery({
    queryKey: [...orderQueryKeys.lists(), "summary", workspace, customer],
    queryFn: () =>
      orderWorkspaceControllerSummaryV1({
        path: { workspace },
        query: { customer },
      }).then((res) => res.data.data),
    enabled: !!workspace && !!customer,
  });

  return { ...rest, summary: data };
};

/**
 * A confirmed or cancelled order changes the learned cycles, so groups
 * refresh too, and the sidebar's Chờ chốt count. A new order may take a
 * code, so the settings' next code refreshes too.
 */
const useInvalidateOrders = () => {
  const queryClient = useQueryClient();

  return (id?: string) => {
    queryClient.invalidateQueries({ queryKey: orderQueryKeys.lists() });
    queryClient.invalidateQueries({ queryKey: productGroupQueryKeys.all });
    queryClient.invalidateQueries({ queryKey: navCountQueryKeys.all });
    queryClient.invalidateQueries({ queryKey: orderSettingsKeys });

    if (id) {
      queryClient.invalidateQueries({ queryKey: orderQueryKeys.detail(id) });
    }
  };
};

export const useCreateOrder = (workspace: string) => {
  const invalidate = useInvalidateOrders();

  return useMutation({
    mutationFn: (body: OrderCreateRequestDto) =>
      orderWorkspaceControllerCreateV1({
        path: { workspace },
        body,
      }).then((res) => res.data.data),
    onSuccess: () => invalidate(),
  });
};

export const useUpdateOrder = (workspace: string, id: string) => {
  const invalidate = useInvalidateOrders();

  return useMutation({
    mutationFn: (body: OrderUpdateRequestDto) =>
      orderWorkspaceControllerUpdateV1({
        path: { workspace, order: id },
        body,
      }).then((res) => res.data.data),
    onSuccess: () => invalidate(id),
  });
};

export const useConfirmOrder = (workspace: string, id: string) => {
  const invalidate = useInvalidateOrders();

  return useMutation({
    mutationFn: () =>
      orderWorkspaceControllerConfirmV1({
        path: { workspace, order: id },
      }).then((res) => res.data.data),
    onSuccess: () => invalidate(id),
  });
};

export const useCancelOrder = (workspace: string, id: string) => {
  const invalidate = useInvalidateOrders();

  return useMutation({
    mutationFn: () =>
      orderWorkspaceControllerCancelV1({
        path: { workspace, order: id },
      }).then((res) => res.data.data),
    onSuccess: () => invalidate(id),
  });
};

/** Sends each request's rows in turn: the endpoint takes 200 rows at most. */
const importOrderChunks = async (
  workspace: string,
  chunks: OrderImportRowRequestDto[][],
  dryRun: boolean,
  onChunk?: (result: OrderImportResponseDto) => void,
) => {
  const results: OrderImportResponseDto[] = [];

  for (const rows of chunks) {
    const result = await orderWorkspaceControllerImportV1({
      path: { workspace },
      body: { rows, dryRun },
    }).then((res) => res.data.data);

    results.push(result);
    onChunk?.(result);
  }

  return results;
};

/** What a file would import, one result per request; writes nothing. */
export const useOrderImportPreview = (
  workspace: string,
  chunks: OrderImportRowRequestDto[][],
) =>
  useQuery({
    queryKey: [...orderQueryKeys.all, "import-preview", workspace, chunks],
    queryFn: () => importOrderChunks(workspace, chunks, true),
    enabled: !!workspace && chunks.length > 0,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });

export const useImportOrders = (workspace: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      chunks,
      onChunk,
    }: {
      chunks: OrderImportRowRequestDto[][];
      onChunk?: (result: OrderImportResponseDto) => void;
    }) => importOrderChunks(workspace, chunks, false, onChunk),
    // Also after a failure: the requests before it were imported.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: orderQueryKeys.lists() });
      queryClient.invalidateQueries({ queryKey: productGroupQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: customerQueryKeys.lists() });
      queryClient.invalidateQueries({ queryKey: orderSettingsKeys });
    },
  });
};
