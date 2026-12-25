import { arrivalSourceFromParam } from "@/components/customer-arrival/arrival-source-param";
import { useQueryParams } from "@repo/ui/hooks";
import { CUSTOMER_LIST_PAGE_SIZE } from "../../../../constants";

/** Every URL search param the customer list table reads. */
const CUSTOMER_TABLE_PARAMS = [
  "page",
  "search",
  "tag",
  "stage",
  "permission",
  "dormant",
  "arrival",
  "arrivalSource",
  "order",
];

/** `-field` sorts descending; none leaves the server default (last message). */
const toOrder = (order?: string) =>
  order
    ? {
        orderBy: order.replace(/^-/, ""),
        orderDirection: order.startsWith("-") ? "DESC" : "ASC",
      }
    : { orderBy: undefined, orderDirection: undefined };

/** Shapes the URL params into the customer list endpoint query. */
export const useCustomerTableQuery = (pageSize = CUSTOMER_LIST_PAGE_SIZE) => {
  const raw = useQueryParams(CUSTOMER_TABLE_PARAMS);

  return {
    raw,
    searchParams: {
      perPage: pageSize,
      page: raw.page ? Number(raw.page) : 1,
      search: raw.search || undefined,
      tag: raw.tag || undefined,
      stage: raw.stage || undefined,
      permission: raw.permission || undefined,
      dormant: raw.dormant ? raw.dormant === "true" : undefined,
      arrival: raw.arrival || undefined,
      arrivalSource: raw.arrivalSource
        ? arrivalSourceFromParam(raw.arrivalSource)
        : undefined,
      ...toOrder(raw.order),
    },
  };
};
